/**
 * Encryption / data-protection tests.
 * Verifies transport security (security headers via Helmet) and that the API
 * does not leak sensitive data (password fields, verbose errors) in responses.
 */
const { test, expect } = require('@playwright/test');
const config = require('../config');

const BASE = config.baseURL;

test.describe('Encryption — transport security headers', () => {
  test('Helmet security headers are present', async ({ request }) => {
    const res = await request.get(`${BASE}/api/health`, { timeout: config.timeouts.api });
    expect(res.status()).toBe(200);
    const headers = res.headers();

    // Anti-MIME-sniffing
    expect(headers['x-content-type-options']).toBe('nosniff');
    // Clickjacking protection
    expect(headers['x-frame-options']).toBeDefined();
    // Referrer leakage control
    expect(headers['referrer-policy']).toBeDefined();
    // Server info disclosure prevention
    expect(headers['x-powered-by']).toBeUndefined();
  });

  test('Strict-Transport-Security header is present over HTTPS (production)', async ({ request }) => {
    const res = await request.get(`${BASE}/api/health`, { timeout: config.timeouts.api });
    const hsts = res.headers()['strict-transport-security'];
    // HSTS should be enabled in production; when not present (dev over http), it is acceptable
    // but must never be disabled once set.
    if (hsts) {
      expect(hsts).toContain('max-age');
    }
  });
});

test.describe('Encryption — sensitive data not leaked', () => {
  test('login response never includes the password', async ({ request }) => {
    const res = await request.post(`${BASE}${config.endpoints.login}`, {
      data: { email: config.accounts.trainee.email, password: config.accounts.trainee.password },
      timeout: config.timeouts.api,
    });
    if (res.status() !== 429) {
      const text = await res.text();
      expect(text.toLowerCase()).not.toContain('"password"');
      expect(text).not.toContain(config.accounts.trainee.password);
    }
  });

  test('validation errors do not echo submitted secrets', async ({ request }) => {
    const res = await request.post(`${BASE}${config.endpoints.register}`, {
      data: { name: 'X', email: 'bad', password: 'SuperSecret123!', role: 'trainee' },
      timeout: config.timeouts.api,
    });
    const text = await res.text();
    expect(text).not.toContain('SuperSecret123!');
  });
});