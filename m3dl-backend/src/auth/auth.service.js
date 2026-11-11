const crypto = require('crypto');
const supabaseAdmin = require('./supabase-admin');
const cacheService = require('../services/cache.service');
const AppError = require('../utils/AppError');

// ---------------------------------------------------------------------------
// JWT verification cache (FIX 1 — highest impact)
//
// Every authenticated request used to call supabase.auth.getUser(token), an
// ~400ms network RPC. Verified tokens are now cached locally for 5 minutes:
//
//   cache key : m3dl:jwt:{sha256(token)}
//   TTL       : 300s (5 min)
//   fallback  : any cache failure degrades to a normal Supabase call — the
//               cache layer NEVER breaks authentication.
//
// A per-user session index (m3dl:user:{supabaseId}:jwtSessions) records which
// token hashes are cached so logout-all / password-change / account-deletion
// can still purge every cached session of that user.
// ---------------------------------------------------------------------------

const JWT_CACHE_TTL_SECONDS = 300;   // 5 minutes
const JWT_CACHE_PREFIX = 'm3dl:jwt:';
const SESSION_INDEX_PREFIX = 'm3dl:user:';
const SESSION_INDEX_SUFFIX = ':jwtSessions';
const MAX_INDEXED_SESSIONS = 50;     // memory bound per user

/** SHA-256 hex digest of a JWT — never store raw tokens as cache keys. */
function hashToken(token) {
  return crypto.createHash('sha256').update(String(token)).digest('hex');
}

function jwtCacheKey(tokenHash) {
  return `${JWT_CACHE_PREFIX}${tokenHash}`;
}

function sessionIndexKey(supabaseId) {
  return `${SESSION_INDEX_PREFIX}${supabaseId}${SESSION_INDEX_SUFFIX}`;
}

/**
 * Record a cached token hash under the user's session index so logout-all can
 * revoke everything. Best-effort: never blocks or throws in the auth path.
 */
async function addSessionToUserIndex(supabaseId, tokenHash) {
  try {
    const key = sessionIndexKey(supabaseId);
    const existing = await cacheService.get(key);
    const hashes = Array.isArray(existing) ? existing : [];
    if (!hashes.includes(tokenHash)) {
      hashes.push(tokenHash);
      // Trim oldest entries so unbounded session growth can't grow memory.
      if (hashes.length > MAX_INDEXED_SESSIONS) {
        hashes.splice(0, hashes.length - MAX_INDEXED_SESSIONS);
      }
      // Keep the index alive slightly longer than the longest token TTL.
      await cacheService.set(key, hashes, JWT_CACHE_TTL_SECONDS * 4);
    }
  } catch (err) {
    // Non-fatal: index refresh failures only affect logout-all coverage.
  }
}

class AuthService {
  /**
   * Verify a Supabase access token and return the Supabase user.
   * Used by middleware and controllers to validate sessions.
   *
   * CACHE-FIRST (FIX 1):
   *   1. compute m3dl:jwt:{sha256(token)}
   *   2. on hit  → return cached Supabase user (0ms, no RPC)
   *   3. on miss → supabase.auth.getUser(token), then cache for 300s
   *
   * @param {string} accessToken - The JWT access token
   * @returns {Promise<object>} Supabase user object
   * @throws {AppError} If token is invalid or expired
   */
  async verifySession(accessToken) {
    let tokenHash = null;
    let cacheKey = null;

    // 1. Cache lookup first (any failure ⇒ fall through to Supabase).
    try {
      tokenHash = hashToken(accessToken);
      cacheKey = jwtCacheKey(tokenHash);
      const cached = await cacheService.get(cacheKey);
      if (cached && typeof cached === 'object' && cached.id) {
        return cached;
      }
    } catch (err) {
      // Cache error → treat as a miss; Supabase remains the source of truth.
    }

    // 2. Verified against Supabase (single RPC per token per 5 minutes).
    const { data, error } = await supabaseAdmin.auth.getUser(accessToken);

    if (error || !data?.user) {
      throw new AppError('Invalid or expired session', 401, 'INVALID_SESSION');
    }

    // 3. Populate the cache only after a successful verification.
    if (cacheKey) {
      try {
        await cacheService.set(cacheKey, data.user, JWT_CACHE_TTL_SECONDS);
        await addSessionToUserIndex(data.user.id, tokenHash);
      } catch (err) {
        // Non-fatal: the request already succeeded; caching is best-effort.
      }
    }

    return data.user;
  }

  /** Invalidate the JWT cache entry for ONE token (used by /auth/logout). */
  async invalidateSession(accessToken) {
    try {
      const tokenHash = hashToken(accessToken);
      await cacheService.delete(jwtCacheKey(tokenHash));
      return true;
    } catch (err) {
      return false;
    }
  }

  /**
   * Invalidate EVERY cached JWT session for a Supabase user.
   * Used by logout-all / password change / account deletion.
   */
  async invalidateAllUserSessions(supabaseId) {
    if (!supabaseId) return false;
    try {
      const indexKey = sessionIndexKey(supabaseId);
      const hashes = await cacheService.get(indexKey);
      if (Array.isArray(hashes) && hashes.length) {
        await Promise.all(hashes.map((h) => cacheService.delete(jwtCacheKey(h))));
      }
      await cacheService.delete(indexKey);
      return true;
    } catch (err) {
      return false;
    }
  }

  /**
   * Send a password reset email via Supabase.
   * @param {string} email - User's email address
   * @returns {Promise<void>}
   */
  async resetPassword(email) {
    const { error } = await supabaseAdmin.auth.resetPasswordForEmail(email, {
      redirectTo: process.env.SUPABASE_RESET_REDIRECT_URL || undefined,
    });

    if (error) {
      throw new AppError('Failed to send password reset email', 500, 'RESET_EMAIL_FAILED');
    }
  }

  /**
   * Set a new password using the one-time recovery LINK token
   * (#access_token=...&type=recovery that Supabase e-mails to the member).
   * Possession of the token proves the requester opened the e-mail link, so
   * no separate OTP code is required. The token is short-lived (1h) and is
   * verified against Supabase before anything is changed.
   * @param {string} accessToken - Recovery session access token from the link
   * @param {string} newPassword - The member's chosen new password
   * @returns {Promise<object>} The Supabase user whose password changed
   */
  async resetPasswordWithToken(accessToken, newPassword) {
    const { data, error } = await supabaseAdmin.auth.getUser(accessToken);
    if (error || !data?.user) {
      throw new AppError('الرابط غير صالح أو انتهت صلاحيته — اطلب رابط جديد', 400, 'INVALID_RECOVERY_TOKEN');
    }

    await this.adminUpdateUser(data.user.id, { password: String(newPassword) });

    // Cached sessions for this member are now stale (password changed).
    await this.invalidateAllUserSessions(data.user.id);

    return data.user;
  }

  /**
   * Create a new user in Supabase Auth (admin operation).
   * Used by owner/super_owner when creating coach/trainee accounts.
   * @param {string} email - User's email
   * @param {string} password - Temporary or chosen password
   * @param {object} [userData={}] - Additional user metadata
   * @param {boolean} [emailConfirm=true] - Whether email is pre-verified
   * @returns {Promise<object>} Supabase user object
   */
  async adminCreateUser(email, password, userData = {}, emailConfirm = true) {
    const { data, error } = await supabaseAdmin.auth.admin.createUser({
      email,
      password,
      email_confirm: emailConfirm,
      user_metadata: userData,
    });

    if (error) {
      throw new AppError(
        `Failed to create auth user: ${error.message}`,
        400,
        'AUTH_CREATE_FAILED'
      );
    }

    return data.user;
  }

  /**
   * Update a Supabase Auth user (admin operation).
   * @param {string} uid - Supabase user ID
   * @param {object} data - Fields to update (email, password, user_metadata, etc.)
   * @returns {Promise<object>} Updated Supabase user
   */
  async getRecoveryUser(user, email) {
    if (!user?.supabaseId || !email) return null;
    const { data, error } = await supabaseAdmin.auth.admin.getUserById(user.supabaseId);
    if (error) throw new AppError('Unable to verify recovery identity', 503, 'AUTH_LOOKUP_FAILED');
    const identity = data?.user;
    const normalized = String(email).trim().toLowerCase();
    if (!identity || identity.id !== user.supabaseId || !identity.email_confirmed_at ||
        String(identity.email || '').trim().toLowerCase() !== normalized) return null;
    return identity;
  }

  async adminUpdateUser(uid, data) {
    const { data: updated, error } = await supabaseAdmin.auth.admin.updateUserById(uid, data);

    if (error) {
      throw new AppError(
        `Failed to update auth user: ${error.message}`,
        400,
        'AUTH_UPDATE_FAILED'
      );
    }

    return updated.user;
  }

  /**
   * Delete a Supabase Auth user (admin operation).
   * @param {string} uid - Supabase user ID
   * @returns {Promise<void>}
   */
  async adminDeleteUser(uid) {
    const { error } = await supabaseAdmin.auth.admin.deleteUser(uid);

    if (error) {
      throw new AppError(
        `Failed to delete auth user: ${error.message}`,
        400,
        'AUTH_DELETE_FAILED'
      );
    }
  }

  /**
   * Find a Supabase Auth user by email (admin operation).
   * @param {string} email - User's email
   * @returns {Promise<object|null>} Supabase user or null if not found
   */
  async adminGetUserByEmail(email) {
    // NOTE: supabase-js v2 removed admin.getUserByEmail() - the GoTrue admin
    // API only offers listUsers(), so we page through and match the e-mail.
    const target = String(email || '').trim().toLowerCase();
    if (!target) return null;

    for (let page = 1; page <= 10; page += 1) {
      const { data, error } = await supabaseAdmin.auth.admin.listUsers({ page, perPage: 200 });

      if (error) {
        throw new AppError(
          `Failed to lookup auth user: ${error.message}`,
          400,
          'AUTH_LOOKUP_FAILED'
        );
      }

      const users = (data && data.users) || [];
      const found = users.find((u) => String(u.email || '').toLowerCase() === target);
      if (found) return found;
      if (users.length < 200) break;
    }

    // User not found is not an error — return null
    return null;
  }

  /**
   * Sign in a user with email and password (used by the /auth/login bridge).
   * Keeps Supabase as the single source of truth for authentication.
   * @param {string} email - User's email
   * @param {string} password - User's password
   * @returns {Promise<{accessToken: string, user: object}>} Session token + Supabase user
   * @throws {AppError} If credentials are invalid
   */
  async signInWithPassword(email, password) {
    const { data, error } = await supabaseAdmin.auth.signInWithPassword({
      email,
      password,
    });

    if (error) {
      throw new AppError(
        error.message === 'Invalid login credentials'
          ? 'Invalid email or password'
          : error.message,
        401,
        'INVALID_CREDENTIALS'
      );
    }

    return {
      accessToken: data.session.access_token,
      // Refresh token lets the client renew the session before it expires
      // (Supabase access tokens live ~1h). Returned to the login pages so a
      // long-lived tab doesn't bounce the user back to the login screen.
      refreshToken: data.session.refresh_token || null,
      expiresIn: data.session.expires_in || null,
      user: data.user,
    };
  }

}

module.exports = new AuthService();
