/**
 * Module4 (System Control) - feature flags.
 *   GET    /api/system-flags            -> list every flag (FeatureFlag table)
 *   PATCH  /api/system-flags  { id | key, enabled } -> toggle + audit
 * Direct SQL (no Prisma): the control project must not bundle the core schema.
 * NOTE: the core reads flags through its own cache -> propagation <=5 minutes.
 */
const db = require('./_lib/db');
const session = require('./_lib/session');
const audit = require('./_lib/audit');
const { ok, fail, readBody } = require('./_lib/respond');

module.exports = async function handler(req, res) {
  if (req.method === 'GET') {
    const admin = await session.requireAdmin(req, res);
    if (!admin) return;
    const r = await db.query(
      'SELECT id, key, name, description, enabled, "updatedAt" FROM "FeatureFlag" ORDER BY key ASC'
    );
    return ok(res, r.rows, 'Flags loaded');
  }

  if (req.method === 'PATCH' || req.method === 'PUT') {
    const admin = await session.requireAdmin(req, res);
    if (!admin) return;
    const body = await readBody(req);
    if (!body || (body.id === undefined && !body.key)) return fail(res, 400, 'id or key is required', 'VALIDATION');
    if (typeof body.enabled !== 'boolean') return fail(res, 400, 'enabled must be boolean', 'VALIDATION');

    const r = body.id
      ? await db.query('UPDATE "FeatureFlag" SET enabled = $1, "updatedAt" = NOW() WHERE id = $2 RETURNING id, key, name, enabled', [body.enabled, String(body.id)])
      : await db.query('UPDATE "FeatureFlag" SET enabled = $1, "updatedAt" = NOW() WHERE key = $2 RETURNING id, key, name, enabled', [body.enabled, String(body.key)]);

    if (!r.rows.length) return fail(res, 404, 'Flag not found', 'NOT_FOUND');

    await audit.append({
      adminId: admin.sub,
      adminEmail: admin.email,
      action: body.enabled ? 'system.flag.enable' : 'system.flag.disable',
      payload: { key: r.rows[0].key, id: r.rows[0].id },
      outcome: 'ok',
    });
    return ok(res, r.rows[0], 'Flag updated (core cache refreshes within5 minutes)');
  }

  return fail(res, 405, 'Method not allowed', 'METHOD');
};
