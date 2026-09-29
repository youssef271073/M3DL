/**
 * Backup readiness tests (static).
 * Verifies that a database backup utility exists and is wired to the DB config,
 * so that data can be restored in case of loss.
 */
const fs = require('fs');
const path = require('path');
const { test, expect } = require('@playwright/test');

const root = path.join(__dirname, '..', '..');
const backendDir = path.join(root, 'm3dl-backend');

function readIfExists(p) {
  try { return fs.readFileSync(p, 'utf8'); } catch { return null; }
}

test.describe('Backup — backup utility', () => {
  test('a DB backup script exists', () => {
    const candidates = [
      path.join(root, 'scripts', 'backup-db.js'),
      path.join(backendDir, 'scripts', 'backup-db.js'),
    ];
    const exists = candidates.some(p => fs.existsSync(p));
    expect(exists).toBe(true);
  });

  test('backup script references DATABASE_URL (no hard-coded secrets)', () => {
    const backupSrc = findBackupSource();
    expect(backupSrc).toBeTruthy();
    expect(backupSrc).toContain('DATABASE_URL');
    expect(backupSrc).not.toMatch(/postgres(ql)?:\/\/[^:]+:[^@]+@/); // no embedded creds
  });

  test('backup output goes to a dedicated non-source directory', () => {
    const backupSrc = findBackupSource();
    expect(/backups?/i.test(backupSrc)).toBe(true);
  });
});

test.describe('Backup — configuration hygiene', () => {
  test('.env.example advertises DATABASE_URL', () => {
    const envExample = readIfExists(path.join(backendDir, '.env.example')) || '';
    expect(envExample).toContain('DATABASE_URL');
  });

  test('prisma schema/migration directory exists (restorable schema)', () => {
    expect(fs.existsSync(path.join(backendDir, 'prisma', 'schema.prisma'))).toBe(true);
    expect(fs.existsSync(path.join(backendDir, 'prisma', 'migrations'))).toBe(true);
  });
});

// -- helpers -------------------------------------------------------------

function findBackupSource() {
  const candidates = [
    path.join(root, 'scripts', 'backup-db.js'),
    path.join(backendDir, 'scripts', 'backup-db.js'),
  ];
  for (const p of candidates) {
    const src = readIfExists(p);
    if (src) return src;
  }
  return '';
}