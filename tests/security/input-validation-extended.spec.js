/**
 * Extended input-validation tests.
 * Focuses on the login endpoint (public, no rate-limit in test mode) to verify
 * the API rejects malformed auth payloads before any processing occurs.
 */
const { test, expect } = require('@playwright/test');
const config = require('../config');

const BASE = config.baseURL;
const LOGIN = config.endpoints.login;
const REJECTED = [400, 401, 422, 429];

const badLoginPayloads = [
  {},
  { email: '' },
  { password: '' },
  { email: '', password: '' },
  { email: 'not-an-email', password: 'x'.repeat(8) },
  { email: 'a@b.com', password: 12345 }, // non-string password
  { email: 42, password: 'secret' }, // non-string email
];

test.describe('Input validation — login', () => {
  for (const [i, payload] of badLoginPayloads.entries()) {
    test(`rejects login payload #${i + 1}`, async ({ request }) => {
      const res = await request.post(`${BASE}${LOGIN}`, { data: payload, timeout: config.timeouts.api });
      expect(REJECTED.includes(res.status()), `got ${res.status()}`).toBe(true);
    });
  }
});

test.describe('Input validation — pricing', () => {
  test('monthly price with an invalid months value does not crash', async ({ request }) => {
    const res = await request.post(`${BASE}/api/pricing/calculate`, {
      data: { months: 'abc', role: 'trainee' },
      timeout: config.timeouts.api,
    });
    expect(res.status() < 500, `got ${res.status()}`).toBe(true);
  });
});