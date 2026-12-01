/**
 * Active admin sessions (Module7 extension).
 *   GET    /api/security-sessions               -> active sessions (current flagged)
 *   DELETE /api/security-sessions/:jti          -> revoke one session (immediate)
 *   POST   /api/security-sessions/revoke-others -> revoke all except current
 */
const session = require('./_lib/session');
const audit = require('./_lib/audit');
const { ok, fail } = require('./_lib/respond');

module.exports = async function handler(req, res) {
  const method = (req.method || 'GET').toUpperCase();
  const urlPath = (req.url.split('?')[0] || '');

  if (method === 'GET') {
    const admin = await session.requireAdmin(req, res);
    if (!admin) return;
    const list = await session.listActive(admin.jti);
    return ok(res, list, 'Sessions loaded');
  }

  if (method === 'POST' && urlPath.endsWith('/revoke-others')) {
    const admin = await session.requireAdmin(req, res);
    if (!admin) return;
    const n = await session.revokeOthers(admin.sub, admin.jti);
    await audit.append({
      adminId: admin.sub, adminEmail: admin.email,
      action: 'session.revoked_others', payload: { count: n, ip: session.clientMeta(req).ip }, outcome: 'ok',
    });
    return ok(res, { revoked: n }, `تم إلغاء ${n} جلسة`);
  }

  if (method === 'DELETE') {
    const admin = await session.requireAdmin(req, res);
    if (!admin) return;
    const jti = decodeURIComponent(urlPath.split('/').pop() || '');
    if (!jti) return fail(res, 400, 'jti is required', 'VALIDATION');
    if (jti === admin.jti) return fail(res, 400, 'Use logout for the current session', 'CURRENT_SESSION');
    const found = await session.revoke(jti);
    if (!found) return fail(res, 404, 'Session not found or already expired', 'NOT_FOUND');
    await audit.append({
      adminId: admin.sub, adminEmail: admin.email,
      action: 'session.revoked', payload: { jti, ip: session.clientMeta(req).ip }, outcome: 'ok',
    });
    return ok(res, { jti }, 'تم إلغاء الجلسة فورًا');
  }

  return fail(res, 405, 'Method not allowed', 'METHOD');
};
