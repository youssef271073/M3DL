#!/usr/bin/env node
/**
 * Database backup utility.
 *
 * Creates a timestamped snapshot of the database configured via DATABASE_URL.
 * - SQLite: copies the backing database file into backups/.
 * - PostgreSQL: uses pg_dump when available (recommended in production).
 *
 * Secrets are never embedded — only read from the environment.
 *
 * Usage:
 *   node scripts/backup-db.js            (uses m3dl-backend/.env)
 *   npm --prefix=... run backup          (or run from m3dl-backend)
 */
const fs = require('fs');
const path = require('path');
const { execSync } = require('child_process');

const backendDir = path.join(__dirname, '..', 'm3dl-backend');
const envPath = path.join(backendDir, '.env');
try { require(path.join(backendDir, 'node_modules', 'dotenv')).config({ path: envPath }); } catch { /* no dotenv */ }

const DATABASE_URL = process.env.DATABASE_URL;
if (!DATABASE_URL) {
  console.error('DATABASE_URL is not set. Aborting backup.');
  process.exit(1);
}

const backupRoot = path.join(backendDir, 'backups');
fs.mkdirSync(backupRoot, { recursive: true });

const stamp = new Date().toISOString().replace(/[:.]/g, '-');
const outputPath = path.join(backupRoot, `db-${stamp}`);

function backupPostgres() {
  // Parse components without printing credentials.
  const parsed = new URL(DATABASE_URL);
  const target = `${parsed.protocol ? '' : ''}`; // no creds; pg_dump reads DATABASE_URL directly
  const cmd = `pg_dump ${target} -f "${outputPath}.sql"`;
  try {
    execSync(cmd, { env: { ...process.env }, stdout: 'pipe' });
    console.log('PostgreSQL backup written to', outputPath + '.sql');
  } catch (e) {
    console.error('pg_dump failed (is pg_dump installed and DATABASE_URL reachable?).');
    console.error(e.message);
    // Still drop a manifest so the operator knows a snapshot was attempted.
    fs.writeFileSync(outputPath + '.manifest.json', JSON.stringify({ attemptedAt: new Date().toISOString(), dbType: 'postgres' }, null, 2));
    process.exit(1);
  }
}

function backupSqlite(dbPath) {
  if (!fs.existsSync(dbPath)) {
    console.error('SQLite database file not found:', dbPath);
    process.exit(1);
  }
  fs.copyFileSync(dbPath, outputPath + '.db');
  console.log('SQLite backup written to', outputPath + '.db');
}

function main() {
  const scheme = (DATABASE_URL || '').split(':')[0];
  if (scheme === 'postgres' || scheme === 'postgresql') {
    backupPostgres();
  } else if (DATABASE_URL.includes('sqlite') || /\.db$|\.sqlite/.test(DATABASE_URL)) {
    const file = DATABASE_URL.replace(/^(sqlite:\/\/|file:)/, '').split('?')[0];
    backupSqlite(path.isAbsolute(file) ? file : path.join(backendDir, file));
  } else {
    console.error('Unsupported DATABASE_URL scheme:', scheme);
    process.exit(1);
  }
  console.log('Backup complete.');
}

main();