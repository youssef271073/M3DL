/**
 * GET /api/auth-session — who am I? (frontend boot guard)
 * Returns { admin } when a valid control session cookie is present.
 */
const session = require('./_lib/session');
const { ok, fail } = require('./_lib/respond');

module.exports = async function handler(req, res) {
  if (req.method !== 'GET') return fail(res, 405, 'Method not allowed', 'METHOD');
  const admin = await session.verify(req);
  if (!admin) return fail(res, 401, 'Not signed in', 'UNAUTHENTICATED');
  return ok(res, { admin: { id: admin.sub, email: admin.email, exp: admin.exp } }, 'Session valid');
};
