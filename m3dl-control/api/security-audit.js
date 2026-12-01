/**
 * Module7 (Security) - immutable audit trail.
 *   GET /api/security-audit?action=&outcome=&adminId=&from=&to=&page=&limit=
 * Read-only by design: there is no write/delete path here (append happens
 * inside every Control action via _lib/audit).
 */
const db = require('./_lib/db');
const audit = require('./_lib/audit');
const session = require('./_lib/session');
const { ok, fail } = require('./_lib/respond');

module.exports = async function handler(req, res) {
  if (req.method !== 'GET') return fail(res, 405, 'Method not allowed', 'METHOD');
  const admin = await session.requireAdmin(req, res);
  if (!admin) return;

  const q = req.url.split('?')[1] || '';
  const params = Object.fromEntries(new URLSearchParams(q));

  const result = await audit.list({
    action: params.action || undefined,
    outcome: params.outcome || undefined,
    adminId: params.adminId || undefined,
    from: params.from || undefined,
    to: params.to || undefined,
    page: params.page || 1,
    limit: params.limit || 50,
  });

  // convenience: distinct action list for the filter dropdown (cheap scan)
  let actions = [];
  try {
    const all = await db.query(`SELECT value FROM "AppSettings" WHERE key LIKE 'audit:%' LIMIT 2000`);
    actions = [...new Set(all.rows.map((r) => { try { return JSON.parse(r.value).action; } catch (e) { return null; } }).filter(Boolean))].sort();
  } catch (e) { /* best-effort */ }

  return ok(res, { ...result, actions }, 'Audit loaded');
};
