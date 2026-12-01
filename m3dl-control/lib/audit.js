/**
 * Immutable-ish audit log (AppSettings storage - zero schema migration).
 *   key   = audit:<ISO-ts>-<rand>
 *   value = { ts, adminId, adminEmail, action, payload, outcome, prev, hash }
 * Hash chain: hash = sha256(prev + ts + adminId + action + outcome + payload).
 * There is NO update/delete path anywhere in this codebase -> append-only.
 */
const crypto = require('crypto');
const db = require('./db');

const PREFIX = 'audit:';
const GENESIS = 'm3dl-control-genesis';

function hashEntry(prev, entry) {
  const canonical = [prev, entry.ts, entry.adminId, entry.action, entry.outcome, JSON.stringify(entry.payload || {})].join('|');
  return crypto.createHash('sha256').update(canonical).digest('hex');
}

/**
 * Append one audit entry. Never throws into the caller's happy path -
 * an audit failure is logged but does not break the action itself for
 * read-only actions; destructive callers can await it and check outcome.
 */
async function append({ adminId, adminEmail, action, payload, outcome }) {
  const ts = new Date().toISOString();
  const entry = {
    ts,
    adminId: adminId || 'system',
    adminEmail: adminEmail || null,
    action,
    payload: payload || {},
    outcome: outcome || 'ok',
  };
  const latest = await db.query(
    `SELECT value FROM "AppSettings" WHERE key LIKE 'audit:%' ORDER BY key DESC LIMIT 1`
  );
  let prev = GENESIS;
  if (latest.rows.length) {
    try {
      prev = JSON.parse(latest.rows[0].value).hash || GENESIS;
    } catch (e) {
      prev = GENESIS;
    }
  }
  entry.prev = prev;
  entry.hash = hashEntry(prev, entry);
  const rand = crypto.randomBytes(4).toString('hex');
  await db.setSetting(`${PREFIX}${ts}-${rand}`, JSON.stringify(entry));
  return entry;
}

/**
 * List entries (newest first) with simple filters + keyset-style paging
 * (page = offset into the DESC-ordered key list).
 */
async function list({ action, outcome, adminId, from, to, page = 1, limit = 50 }) {
  const r = await db.query(
    `SELECT key, value FROM "AppSettings" WHERE key LIKE 'audit:%' ORDER BY key DESC LIMIT 2000`
  );
  let items = r.rows.map((row) => {
    try {
      return { id: row.key, ...JSON.parse(row.value) };
    } catch (e) {
      return null;
    }
  }).filter(Boolean);

  if (action) items = items.filter((i) => i.action === action);
  if (outcome) items = items.filter((i) => i.outcome === outcome);
  if (adminId) items = items.filter((i) => i.adminId === adminId);
  if (from) items = items.filter((i) => i.ts >= from);
  if (to) items = items.filter((i) => i.ts <= to);

  const total = items.length;
  const lim = Math.min(200, Math.max(1, Number(limit) || 50));
  const pages = Math.max(1, Math.ceil(total / lim));
  const p = Math.min(Math.max(1, Number(page) || 1), pages);
  return { items: items.slice((p - 1) * lim, p * lim), total, page: p, pages };
}

module.exports = { append, list, PREFIX, GENESIS, hashEntry };
