/**
 * POST /api/auth-verify  { nonce, code }
 * Step2: consumes the single-use challenge, validates TOTP (or an enrollment
 * code, or a recovery code) and issues the control session cookie.
 */
const totp = require('./_lib/totp');
const ratelimit = require('./_lib/ratelimit');
const audit = require('./_lib/audit');
const session = require('./_lib/session');
const db = require('./_lib/db');
const { ok, fail, readBody } = require('./_lib/respond');

module.exports = async function handler(req, res) {
  if (req.method !== 'POST') return fail(res, 405, 'Method not allowed', 'METHOD');
  const body = await readBody(req);
  if (!body) return fail(res, 400, 'Invalid JSON body', 'VALIDATION');
  const nonce = String(body.nonce || '');
  const code = String(body.code || '').trim();
  if (!nonce || !code) return fail(res, 400, 'nonce and code are required', 'VALIDATION');

  const chal = await totp.consumeChallenge(nonce); // single-use
  if (!chal) return fail(res, 400, 'Challenge expired or already used', 'CHALLENGE');

  const locked = await ratelimit.check(chal.email);
  if (locked.locked) return fail(res, 423, `Too many attempts - locked until ${locked.until}`, 'LOCKED');

  // First-time enrollment: verify the staged secret, persist, show recovery ONCE.
  const pending = await db.getSetting(`control:totp_pending:${chal.sub}`);
  if (pending) {
    let recovery = null;
    try {
      recovery = await totp.confirmEnroll(chal.sub, code);
    } catch (e) {
      return fail(res, 500, 'Enrollment failed - try again', 'ENROLL_FAILED');
    }
    if (!recovery) {
      await ratelimit.recordFailure(chal.email);
      await audit.append({ adminId: chal.sub, adminEmail: chal.email, action: 'auth.enroll.failed', payload: {}, outcome: 'denied' });
      return fail(res, 401, 'Invalid code - check your authenticator app', 'BAD_CODE');
    }
    await ratelimit.clear(chal.email);
    await audit.append({ adminId: chal.sub, adminEmail: chal.email, action: 'auth.enroll.completed', payload: {}, outcome: 'ok' });
    session.setCookie(res, await session.issue({ id: chal.sub, email: chal.email, role: 'super_owner' }, session.clientMeta(req)));
    return ok(res, { recoveryCodes: recovery, email: chal.email }, 'Two-factor enabled - save your recovery codes');
  }

  // Returning admin: TOTP or recovery code.
  let result;
  try {
    result = await totp.verifyCode(chal.sub, code);
  } catch (e) {
    return fail(res, 500, 'Verification failed - try again', 'VERIFY_FAILED');
  }
  if (!result.ok) {
    await ratelimit.recordFailure(chal.email);
    await audit.append({ adminId: chal.sub, adminEmail: chal.email, action: 'auth.login.bad_code', payload: { reason: result.reason }, outcome: 'denied' });
    return fail(res, 401, 'Invalid verification code', 'BAD_CODE');
  }

  await ratelimit.clear(chal.email);
  await audit.append({
    adminId: chal.sub,
    adminEmail: chal.email,
    action: 'auth.login.success',
    payload: result.usedRecovery ? { recoveryUsed: true } : {},
    outcome: 'ok',
  });
  session.setCookie(res, await session.issue({ id: chal.sub, email: chal.email, role: 'super_owner' }, session.clientMeta(req)));
  return ok(res, { email: chal.email, recoveryUsed: !!result.usedRecovery }, 'Welcome to the Command Center');
};
