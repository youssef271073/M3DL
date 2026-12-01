/**
 * Postgres access for the Control API.
 *
 * Uses plain `pg` (NOT Prisma) on purpose:
 *  - the control project is its own Vercel root and must not bundle the core
 *    backend's schema;
 *  - the Control only ever touches a tiny, explicit set of tables.
 *
 * Env: CONTROL_DATABASE_URL (restricted role - see SQL/control-role.sql),
 *      falling back to DATABASE_URL (dev / before the role is provisioned).
 */
const { Pool } = require('pg');

const connectionString = process.env.CONTROL_DATABASE_URL || process.env.DATABASE_URL;

const pool = connectionString
  ? new Pool({
      connectionString,
      max: 4,
      idleTimeoutMillis: 30000,
      connectionTimeoutMillis: 8000,
      // Local dev sometimes uses a self-signed cert.
      ssl: /localhost|127\.0\.0\.1/.test(connectionString) ? undefined : { rejectUnauthorized: false },
    })
  : null;

/** Run a parameterized query; throws a friendly error when DB is unconfigured. */
async function query(text, params) {
  if (!pool) {
    const err = new Error('CONTROL_DATABASE_URL/DATABASE_URL is not configured');
    err.code = 'NO_DB';
    throw err;
  }
  return pool.query(text, params);
}

/** Single-row convenience. */
async function one(text, params) {
  const r = await query(text, params);
  return r.rows[0] || null;
}

/** AppSettings read (string value or null). */
async function getSetting(key) {
  const row = await one('SELECT value FROM "AppSettings" WHERE key = $1', [key]);
  return row ? row.value : null;
}

/** AppSettings upsert (string value). */
async function setSetting(key, value) {
  await query(
    `INSERT INTO "AppSettings" (id, key, value, "createdAt", "updatedAt")
     VALUES (gen_random_uuid()::text, $1, $2, NOW(), NOW())
     ON CONFLICT (key) DO UPDATE SET value = EXCLUDED.value, "updatedAt" = NOW()`,
    [key, value]
  );
}

/** AppSettings delete (idempotent). */
async function delSetting(key) {
  await query('DELETE FROM "AppSettings" WHERE key = $1', [key]);
}

module.exports = { pool, query, one, getSetting, setSetting, delSetting };
