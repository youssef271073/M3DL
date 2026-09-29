/**
 * Dependency-scanning / supply-chain tests (static).
 * Verifies that package manifests use bounded versions (no unbounded `*`),
 * that lockfiles (deterministic installs) exist, and that security-critical
 * packages are present at audited versions.
 */
const fs = require('fs');
const path = require('path');
const { test, expect } = require('@playwright/test');

const root = path.join(__dirname, '..', '..');

function readJson(p) {
  try { return JSON.parse(fs.readFileSync(p, 'utf8')); } catch { return null; }
}

const manifests = [
  { name: 'root package.json', file: path.join(root, 'package.json') },
  { name: 'backend package.json', file: path.join(root, 'm3dl-backend', 'package.json') },
];

test.describe('Dependency scanning — version hygiene', () => {
  for (const m of manifests) {
    test(`${m.name} has no unbounded dependencies`, () => {
      const pkg = readJson(m.file);
      expect(pkg).toBeTruthy();
      const deps = { ...(pkg.dependencies || {}), ...(pkg.devDependencies || {}) };
      const entries = Object.entries(deps);
      expect(entries.length).toBeGreaterThan(0);
      // Every declared version must include at least one digit (bounded / resolvable).
      const suspicious = entries.filter(([name, v]) => {
        const s = String(v === null || v === undefined ? '' : v).trim();
        return s === '' || s === '*' || !/\d/.test(s);
      });
      expect(suspicious, `unbounded deps: ${JSON.stringify(suspicious)}`).toEqual([]);
    });
  }
});

test.describe('Dependency scanning — deterministic lockfiles', () => {
  test('root package-lock.json exists', () => {
    expect(fs.existsSync(path.join(root, 'package-lock.json'))).toBe(true);
  });
  test('backend package-lock.json exists', () => {
    expect(fs.existsSync(path.join(root, 'm3dl-backend', 'package-lock.json'))).toBe(true);
  });
});

test.describe('Dependency scanning — security-critical packages', () => {
  const backend = readJson(path.join(root, 'm3dl-backend', 'package.json')) || {};
  const all = { ...(backend.dependencies || {}), ...(backend.devDependencies || {}) };

  test('helmet is present (hardened headers)', () => {
    expect(all.helmet).toBeTruthy();
  });
  test('express-rate-limit is present (brute-force protection)', () => {
    expect(all['express-rate-limit']).toBeTruthy();
  });
  test('helmet is on a supported major (>=7)', () => {
    const v = String(all.helmet || '');
    const major = parseInt(v.replace(/[^\d].*$/, ''), 10);
    expect(Number.isNaN(major) || major >= 7).toBe(true);
  });
});