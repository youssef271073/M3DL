/**
 * GET  /api/auth-recovery            -> { enrolled, remaining }
 * POST /api/auth-recovery  { code }   -> rotate: verify TOTP/recovery, issue10 NEW codes
 * (Recovery codes are the break-glass path; rotating them after a device
 * change is a normal security operation and is fully audited.)
 */
const totp = require('./_lib/totp');
const audit = require('./_lib/audit');
const session = require('./_lib/session');
const { ok, fail, readBody } = require('./_lib/respond');

module.exports = async function handler(req, res) {
  if (req.method === 'GET') {
    const admin = await session.requireAdmin(req, res);
    if (!admin) return;
    const remaining = await totp.remaining(admin.sub);
    return ok(res, { enrolled: remaining >= 0, remaining }, 'Recovery status');
  }

  if (req.method === 'POST') {
    const admin = await session.requireAdmin(req, res);
    if (!admin) return;
    const body = await readBody(req);
    const code = body && String(body.code || '').trim();
    if (!code) return fail(res, 400, 'Verification code is required', 'VALIDATION');

    let fresh;
    try {
      fresh = await totp.regenerate(admin.sub, code);
    } catch (e) {
      return fail(res, 500, 'Rotation failed - try again', 'ROTATE_FAILED');
    }
    if (!fresh) {
      await audit.append({ adminId: admin.sub, adminEmail: admin.email, action: 'auth.recovery.rotate_failed', payload: {}, outcome: 'denied' });
      return fail(res, 401, 'Invalid verification code', 'BAD_CODE');
    }
    await audit.append({ adminId: admin.sub, adminEmail: admin.email, action: 'auth.recovery.rotated', payload: { count: fresh.length }, outcome: 'ok' });
    return ok(res, { recoveryCodes: fresh }, 'New recovery codes generated');
  }

  return fail(res, 405, 'Method not allowed', 'METHOD');
};
