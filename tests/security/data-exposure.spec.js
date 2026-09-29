/**
 * Data-exposure (PII) tests.
 * Verifies that authenticated responses never leak internal/secret fields such
 * as password hashes, token versioning, or other DB internals.
 */
const { test, expect } = require('@playwright/test');
const config = require('../config');

const BASE = config.baseURL;

const FORBIDDEN_KEYS = ['password', 'passwordhash', 'tokensecret', 'tokenversion', 'supabasekey', 'service_role', 'srvkey'];

async function login(request) {
  const acct = config.accounts.trainee;
  const res = await request.post(`${BASE}${config.endpoints.login}`, {
    data: { email: acct.email, password: acct.password },
    timeout: config.timeouts.api,
  });
  const body = res.status() === 200 ? await res.json() : {};
  return body.data?.token;
}

test.describe('Data exposure — /auth/me', () => {
  test('does not leak internal credential fields', async ({ request }) => {
    const token = await login(request);
    test.skip(!token, 'could not obtain trainee token');
    const res = await request.get(`${BASE}${config.endpoints.me}`, {
      headers: { Authorization: `Bearer ${token}` },
      timeout: config.timeouts.api,
    });
    expect(res.status()).toBe(200);
    const text = (await res.text()).toLowerCase();
    for (const key of FORBIDDEN_KEYS) {
      expect(text, `response should not contain "${key}"`).not.toContain(key);
    }
  });

  test('still returns expected safe profile fields', async ({ request }) => {
    const token = await login(request);
    test.skip(!token, 'could not obtain trainee token');
    const res = await request.get(`${BASE}${config.endpoints.me}`, {
      headers: { Authorization: `Bearer ${token}` },
      timeout: config.timeouts.api,
    });
    const body = await res.json();
    expect(body.data.user.email).toBe(config.accounts.trainee.email);
    expect(body.data.user.name).toBeDefined();
  });
});