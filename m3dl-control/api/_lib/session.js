/**
 * Control sessions v2: stateless JWT + a SERVER-SIDE registry row per session.
 *   control:sess:<jti> -> { sub, email, iat, exp, ip, ua }
 * - verify() requires the registry row (so logout/revoke kills the session
 *   immediately, not at expiry)
 * - listing active sessions + revoking them = simple AppSettings scans
 * - rev-all is dropped in favour of explicit per-session rows
 */
const jwt = require('jsonwebtoken');
const crypto = require('crypto');
const { parseCookies, serializeCookie, fail } = require('./respond');
const db = require('./db');

const COOKIE = 'ctrl_session';
const TTL_SECONDS = 30 * 60;
const PREFIX = 'control:sess:';

function secret() {
  const s = process.env.CONTROL_SESSION_SECRET;
  if (!s || s.length < 16) throw new Error('CONTROL_SESSION_SECRET missing/too short');
  return s;
}

/** client ip/ua for audit + session registry (Vercel sets x-forwarded-for). */
function clientMeta(req) {
  const fwd = req.headers && req.headers['x-forwarded-for'];
  const ip = (fwd ? String(fwd).split(',')[0].trim() : null) ||
    (req.socket && req.socket.remoteAddress) || null;
  const ua = String((req.headers && req.headers['user-agent']) || '').slice(0, 150);
  return { ip, ua };
}

/** Issue a session token AND persist its registry row (await this). */
async function issue(user, meta) {
  const jti = crypto.randomUUID();
  const iat = Math.floor(Date.now() / 1000);
  const token = jwt.sign(
    { sub: user.id, email: user.email, role: user.role, scope: 'control', jti, iat },
    secret(),
    { expiresIn: TTL_SECONDS, algorithm: 'HS256' }
  );
  await db.setSetting(PREFIX + jti, JSON.stringify({
    sub: user.id,
    email: user.email,
    iat,
    exp: iat + TTL_SECONDS,
    ip: (meta && meta.ip) || null,
    ua: (meta && meta.ua) || null,
  }));
  return token;
}

function setCookie(res, token) {
  res.setHeader('Set-Cookie', serializeCookie(COOKIE, token, { 'Max-Age': TTL_SECONDS, Secure: true }));
}
function clearCookie(res) {
  res.setHeader('Set-Cookie', serializeCookie(COOKIE, '', { 'Max-Age': 0, Secure: true }));
}

async function verify(req) {
  const token = parseCookies(req)[COOKIE];
  if (!token) return null;
  let payload;
  try {
    payload = jwt.verify(token, secret(), { algorithms: ['HS256'] });
  } catch (e) {
    return null;
  }
  if (!payload || payload.scope !== 'control' || payload.role !== 'super_owner' || !payload.jti) return null;
  // registry row must exist (revoked/logged-out sessions are deleted)
  const row = await db.getSetting(PREFIX + payload.jti);
  if (!row) return null;
  try {
    const s = JSON.parse(row);
    if (s.sub !== payload.sub) return null;
  } catch (e) {
    return null;
  }
  payload.jti = payload.jti;
  return payload;
}

/** Express-style guard: attaches nothing; returns admin payload or responds. */
async function requireAdmin(req, res) {
  const method = (req.method || 'GET').toUpperCase();
  if (method !== 'GET' && method !== 'HEAD') {
    if (req.headers['x-control-client'] !== 'web') {
      fail(res, 403, 'Missing X-Control-Client header', 'CSRF');
      return null;
    }
  }
  const admin = await verify(req);
  if (!admin) {
    fail(res, 401, 'Control session required or expired', 'UNAUTHENTICATED');
    return null;
  }
  return admin;
}

/** List active sessions (exp > now), newest first, with `current` marker. */
async function listActive(currentJti) {
  const result = await db.query(
    `SELECT key, value FROM "AppSettings" WHERE key LIKE '${PREFIX}%' ORDER BY key DESC LIMIT 200`
  );
  const now = Math.floor(Date.now() / 1000);
  return result.rows
    .map((r) => {
      try {
        const v = JSON.parse(r.value);
        return { jti: r.key.slice(PREFIX.length), ...v };
      } catch (e) {
        return null;
      }
    })
    .filter((s) => s && s.exp > now)
    .map((s) => Object.assign({}, s, { current: s.jti === currentJti }));
}

/** Revoke one session (row delete = immediate). Returns false if unknown. */
async function revoke(jti) {
  const key = PREFIX + String(jti || '');
  const raw = await db.getSetting(key);
  if (!raw) return false;
  await db.delSetting(key);
  return true;
}

/** Revoke every session of a user except the given current jti. */
async function revokeOthers(userId, keepJti) {
  const result = await db.query(
    `SELECT key, value FROM "AppSettings" WHERE key LIKE '${PREFIX}%' LIMIT 500`
  );
  let n = 0;
  for (const r of result.rows) {
    try {
      const v = JSON.parse(r.value);
      if (v.sub === userId && r.key.slice(PREFIX.length) !== keepJti) {
        await db.delSetting(r.key);
        n++;
      }
    } catch (e) { /* skip corrupt */ }
  }
  return n;
}

/** Delete a user's own row (logout). */
async function revokeSelf(jti) {
  if (jti) await db.delSetting(PREFIX + jti);
}

module.exports = {
  COOKIE, TTL_SECONDS, PREFIX, secret, clientMeta,
  issue, setCookie, clearCookie, verify, requireAdmin,
  listActive, revoke, revokeOthers, revokeSelf,
};
