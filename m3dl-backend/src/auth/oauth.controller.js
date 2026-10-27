/**
 * OAuth (Google / Apple) sign-in helpers built on the existing Supabase Auth.
 *
 * Design notes — kept deliberately small and reuses every existing flow:
 *  - `start` only builds Supabase's /oauth/v1/authorize URL server-side and
 *    returns it; the browser/system browser performs the consent round trip.
 *  - Supabase hands the session tokens back in the URL *fragment* of a
 *    whitelisted redirect target (web page or the app's custom scheme), so no
 *    code exchange and no storage of tokens on the server are needed.
 *  - The receiving page then calls the already-existing POST /auth/login
 *    (Bearer) and, for brand-new users, POST /auth/complete-registration —
 *    which is what guarantees "no duplicate Prisma users" and keeps the
 *    existing role/profile creation logic as the single source of truth.
 *  - Privileged roles are never accepted here: only trainee/coach can be
 *    requested for a new OAuth sign-up; owner/super_owner must keep using the
 *    existing email/password + approval flows.
 *
 * External configuration required (documented in the report):
 *  - Supabase Dashboard → Authentication → Providers: Google (+ Apple) enabled
 *    with their client IDs/secrets.
 *  - Supabase Dashboard → Authentication → URL Configuration → Redirect URLs:
 *      https://m3dl.vercel.app/oauth-callback.html
 *      com.m3dl://oauth-callback
 *      http://localhost:3000/oauth-callback.html   (local dev)
 */
const crypto = require('crypto');
const asyncHandler = require('../middlewares/asyncHandler');
const AppError = require('../utils/AppError');
const { success } = require('../utils/response');
const supabaseAdmin = require('./supabase-admin');

const SUPABASE_URL = process.env.SUPABASE_URL || '';
const SERVICE_KEY = process.env.SUPABASE_SERVICE_ROLE_KEY || '';
// Existing server secret — never hardcode anything here.
const STATE_SECRET = process.env.JWT_SECRET || SERVICE_KEY;
// Public origin of the static frontend (www/ on Vercel).
const CALLBACK_ORIGIN =
  process.env.OAUTH_CALLBACK_ORIGIN || 'https://m3dl.vercel.app';

const PROVIDERS = new Set(['google', 'apple']);
// Privileged roles are intentionally NOT here.
const SIGNUP_ROLES = new Set(['trainee', 'coach']);

const WEB_REDIRECT = `${CALLBACK_ORIGIN}/oauth-callback.html`;
const NATIVE_REDIRECT = 'com.m3dl://oauth-callback';
const DEV_REDIRECTS = [
  'http://localhost:3000/oauth-callback.html',
  'capacitor://localhost/oauth-callback.html',
  'https://localhost/oauth-callback.html',
];

function isAllowedRedirect(target) {
  return target === WEB_REDIRECT || target === NATIVE_REDIRECT || DEV_REDIRECTS.includes(target);
}

function b64url(input) {
  return Buffer.from(input, 'utf8').toString('base64url');
}

function signState(payload) {
  const body = b64url(JSON.stringify(payload));
  const mac = crypto.createHmac('sha256', STATE_SECRET).update(body).digest('base64url');
  return `${body}.${mac}`;
}

function readState(raw) {
  if (!raw || typeof raw !== 'string' || !raw.includes('.')) return null;
  const [body, mac] = raw.split('.');
  const expected = crypto.createHmac('sha256', STATE_SECRET).update(body).digest('base64url');
  const a = Buffer.from(mac);
  const b = Buffer.from(expected);
  if (a.length !== b.length || !crypto.timingSafeEqual(a, b)) return null;
  try {
    return JSON.parse(Buffer.from(body, 'base64url').toString('utf8'));
  } catch {
    return null;
  }
}

/**
 * POST /auth/oauth/start
 * body: { provider: 'google'|'apple', role?: 'trainee'|'coach', redirect?: string }
 * Returns { url } — the consent URL the client should open.
 */
const start = asyncHandler(async (req, res) => {
  const body = req.body || {};
  const provider = String(body.provider || '').toLowerCase();
  if (!PROVIDERS.has(provider)) {
    throw new AppError('Unsupported OAuth provider', 400, 'OAUTH_PROVIDER_UNSUPPORTED');
  }

  const role = body.role ? String(body.role).toLowerCase() : undefined;
  if (role && !SIGNUP_ROLES.has(role)) {
    // Never let a client pick a privileged role; fall back to the safe default.
    throw new AppError('This role cannot use social sign-up', 400, 'OAUTH_ROLE_NOT_ALLOWED');
  }

  const requested = body.redirect ? String(body.redirect) : WEB_REDIRECT;
  const redirect = isAllowedRedirect(requested) ? requested : WEB_REDIRECT;

  const state = signState({ r: redirect, role, p: provider, i: crypto.randomUUID() });

  const url = new URL(`${SUPABASE_URL}/oauth/v1/authorize`);
  url.searchParams.set('provider', provider);
  // Fragment hand-off of the session — tokens never pass through the server.
  url.searchParams.set('redirect_to', `${redirect}${redirect.includes('?') ? '&' : '?'}state=${state}`);

  let location;
  try {
    const r = await fetch(url, {
      redirect: 'manual',
      headers: { apikey: SERVICE_KEY, 'Content-Type': 'application/json' },
    });
    location = r.headers.get('location');
    if (!location && r.status >= 400) {
      const text = await r.text().catch(() => '');
      console.error(`[oauth] authorize failed status=${r.status} provider=${provider} detail=${text.slice(0, 300)}`);
    }
  } catch (err) {
    console.error(`[oauth] authorize request error provider=${provider} message=${err.message}`);
  }

  if (!location) {
    throw new AppError(
      'تعذر بدء تسجيل الدخول الاجتماعي — تأكد من إعداد المزوّد في Supabase',
      502,
      'OAUTH_START_FAILED'
    );
  }

  success(res, { url: location, provider, state }, 'OAuth URL ready');
});

/**
 * POST /auth/oauth/select-role
 * body: { role } + Bearer access token (Supabase session obtained via OAuth).
 * Applies ONLY to brand-new users that have no Prisma row yet, so an existing
 * account's role can never be changed through this path.
 */
const selectRole = asyncHandler(async (req, res) => {
  const role = String((req.body || {}).role || '').toLowerCase();
  if (!SIGNUP_ROLES.has(role)) {
    throw new AppError('This role cannot use social sign-up', 400, 'OAUTH_ROLE_NOT_ALLOWED');
  }
  const token = (require('./auth.helpers').extractBearerToken(req));
  if (!token) throw new AppError('Missing access token', 401, 'UNAUTHORIZED');

  const supabaseUser = await require('./auth.service').verifySession(token);
  if (!supabaseUser?.id) throw new AppError('Invalid session', 401, 'UNAUTHORIZED');

  const prisma = require('../config/prisma');
  const existing = await prisma.user.findUnique({
    where: { supabaseId: supabaseUser.id },
    select: { id: true },
  });
  if (existing) {
    // Existing account: role stays whatever it already is.
    return success(res, { applied: false }, 'Role unchanged');
  }

  const metadata = { ...(supabaseUser.user_metadata || {}), role };
  const { error } = await supabaseAdmin.auth.admin.updateUserById(supabaseUser.id, {
    user_metadata: metadata,
  });
  if (error) {
    console.error(`[oauth] metadata update failed message=${error.message}`);
    throw new AppError('تعذر إعداد الحساب الجديد', 502, 'OAUTH_ROLE_FAILED');
  }
  success(res, { applied: true }, 'Role saved');
});

/**
 * POST /auth/oauth/refresh
 * body: { refresh_token }
 * Rotates a Supabase session server-side; tokens are never logged.
 */
const refresh = asyncHandler(async (req, res) => {
  const refreshToken = String((req.body || {}).refresh_token || '');
  if (!refreshToken) throw new AppError('refresh_token is required', 400, 'VALIDATION_ERROR');

  const { data, error } = await supabaseAdmin.auth.refreshSession({ refresh_token: refreshToken });
  if (error || !data?.session) {
    throw new AppError('Session expired. Please sign in again.', 401, 'SESSION_EXPIRED');
  }
  const s = data.session;
  success(res, {
    token: s.access_token,
    refresh_token: s.refresh_token,
    expires_in: s.expires_in ?? null,
    expires_at: s.expires_at ?? null,
  }, 'Session refreshed');
});

module.exports = { start, selectRole, refresh, WEB_REDIRECT, NATIVE_REDIRECT };
