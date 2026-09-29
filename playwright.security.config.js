/**
 * Dedicated Playwright config for the security test suite (tests/security/*).
 *
 * These tests are API/HTTP-level and use Playwright's `request` fixture
 * (APIRequestContext) — they do NOT launch a browser. This keeps the
 * security suite fast and stable.
 *
 * Run with:
 *   playwright test --config playwright.security.config.js
 */
const { defineConfig } = require('@playwright/test');
const path = require('path');

module.exports = defineConfig({
  testDir: path.join(__dirname, 'tests', 'security'),
  outputDir: path.join(__dirname, 'test-results', 'security'),
  timeout: 60 * 1000,
  expect: { timeout: 15000 },
  fullyParallel: false,
  workers: 1,
  reporter: [
    ['list'],
    ['html', { outputFolder: path.join('..', 'playwright-report', 'security'), open: 'never' }],
  ],
});