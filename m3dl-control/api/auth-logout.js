/**
 * POST /api/auth-logout — clears the control cookie + audits.
 * (The JWT stays valid until expiry but the cookie is gone; for immediate
 * server-side kill use revoke-all from the Security module.)
 */
const session = require('./_lib/session');
const audit = require('./_lib/audit');
const { ok } = require('./_lib/respond');

module.exports = async function handler(req, res) {
  if (req.method !== 'POST') return fail405(res);
  // CSRF: mutating requests must carry the custom header (cross-origin
  // pages cannot set custom headers without a passing preflight).
  if (req.headers['x-control-client'] !== 'web') {
    res.statusCode = 403;
    res.setHeader('Content-Type', 'application/json; charset=utf-8');
    res.end(JSON.stringify({ success: false, message: 'Missing X-Control-Client header', code: 'CSRF' }));
    return;
  }
  const admin = await session.verify(req);
  session.clearCookie(res);
  if (admin) {
    await session.revokeSelf(admin.jti); // server-side kill (not just cookie clear)
    const cm = session.clientMeta(req);
    await audit.append({ adminId: admin.sub, adminEmail: admin.email, action: 'auth.logout', payload: { ip: cm.ip }, outcome: 'ok' });
  }
  return ok(res, { loggedOut: true }, 'Signed out');
};

function fail405(res) {
  res.statusCode = 405;
  res.setHeader('Content-Type', 'application/json; charset=utf-8');
  res.end(JSON.stringify({ success: false, message: 'Method not allowed' }));
}
