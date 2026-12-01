/**
 * TOTP two-factor authentication (authenticator apps) + one-time recovery codes.
 * State lives in AppSettings:
 *   control:totp:<userId>  -> { secret, recovery: [sha256...], enrolledAt }
 *   control:chal:<nonce>   -> { sub, email, exp } short-lived login challenge
 */
const crypto = require('crypto');
const { authenticator } = require('otplib');
const db = require('./db');

const CHALLENGE_TTL_MS = 5 * 60 * 1000;

function totpKey(userId) {
  return `control:totp:${userId}`;
}
function chalKey(nonce) {
  return `control:chal:${nonce}`;
}

async function getEnrollment(userId) {
  const raw = await db.getSetting(totpKey(userId));
  if (!raw) return null;
  try {
    return JSON.parse(raw);
  } catch (e) {
    return null;
  }
}

/** Start enrollment: returns { secret, otpauthUrl } (persisted only after confirm). */
async function startEnroll(userId, email) {
  const secret = authenticator.generateSecret();
  const otpauthUrl = authenticator.keyuri(email || 'admin@m3dl', 'M3DL Command Center', secret);
  // staged secret until the first code is verified
  await db.setSetting(`control:totp_pending:${userId}`, JSON.stringify({ secret, startedAt: Date.now() }));
  return { secret, otpauthUrl };
}

function sha256(v) {
  return crypto.createHash('sha256').update(String(v)).digest('hex');
}

/** Verify the first code against the staged secret and persist enrollment. */
async function confirmEnroll(userId, code) {
  const raw = await db.getSetting(`control:totp_pending:${userId}`);
  if (!raw) throw new Error('NO_ENROLLMENT');
  const { secret } = JSON.parse(raw);
  const clean = String(code || '').replace(/\s+/g, '');
  if (!authenticator.check(clean, secret)) return false;
  const recovery = Array.from({ length: 10 }, () => crypto.randomBytes(5).toString('hex').toUpperCase());
  await db.setSetting(
    totpKey(userId),
    JSON.stringify({ secret, recovery: recovery.map(sha256), enrolledAt: new Date().toISOString() })
  );
  await db.delSetting(`control:totp_pending:${userId}`);
  return recovery; // shown ONCE
}

/** Verify a TOTP code or consume a recovery code. */
async function verifyCode(userId, code) {
  const state = await getEnrollment(userId);
  if (!state) return { ok: false, reason: 'not-enrolled' };
  const clean = String(code || '').replace(/\s+/g, '').toUpperCase();
  // recovery code path (hashed at rest)
  if (state.recovery && state.recovery.includes(sha256(clean))) {
    state.recovery = state.recovery.filter((h) => h !== sha256(clean));
    await db.setSetting(totpKey(userId), JSON.stringify(state));
    return { ok: true, usedRecovery: true };
  }
  // normal TOTP (case-insensitive base32)
  const valid = authenticator.check(String(code || '').replace(/\s+/g, '').toLowerCase().toUpperCase(), state.secret);
  if (!valid) return { ok: false, reason: 'invalid' };
  return { ok: true };
}

/** Create a5-minute login challenge (issued after password succeeds). */
async function createChallenge(userId, email) {
  const nonce = crypto.randomBytes(16).toString('hex');
  await db.setSetting(chalKey(nonce), JSON.stringify({ sub: userId, email, exp: Date.now() + CHALLENGE_TTL_MS }));
  return nonce;
}

/** Consume a challenge (single-use,5-min window). */
async function consumeChallenge(nonce) {
  const raw = await db.getSetting(chalKey(nonce));
  if (!raw) return null;
  await db.delSetting(chalKey(nonce));
  try {
    const c = JSON.parse(raw);
    if (Date.now() > c.exp) return null;
    return c;
  } catch (e) {
    return null;
  }
}

module.exports = { getEnrollment, startEnroll, confirmEnroll, verifyCode, createChallenge, consumeChallenge, regenerate, remaining };

/** How many recovery codes are left (0 when not enrolled). */
async function remaining(userId) {
  const state = await getEnrollment(userId);
  if (!state) return 0;
  return (state.recovery || []).length;
}

/**
 * Rotate recovery codes: requires a valid TOTP (or an unused recovery code,
 * which gets consumed in the process) and replaces the stored hashes with
 * a fresh set of10. Returns the new codes (shown ONCE) or false.
 */
async function regenerate(userId, code) {
  const state = await getEnrollment(userId);
  if (!state) return false;
  const v = await verifyCode(userId, code);
  if (!v.ok) return false;
  const fresh = Array.from({ length: 10 }, () => crypto.randomBytes(5).toString('hex').toUpperCase());
  state.recovery = fresh.map(sha256);
  await db.setSetting(totpKey(userId), JSON.stringify(state));
  return fresh;
}
