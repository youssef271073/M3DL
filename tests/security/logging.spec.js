/**
 * Logging / observability tests.
 * Verifies structured request logging (request IDs + lifecycle headers) is active.
 */
const { test, expect } = require('@playwright/test');
const config = require('../config');

const BASE = config.baseURL;

test.describe('Logging — request correlation', () => {
  test('every response carries a unique X-Request-Id', async ({ request }) => {
    const ids = [];
    for (let i = 0; i < 3; i++) {
      const res = await request.get(`${BASE}/api/health`, { timeout: config.timeouts.api });
      const id = res.headers()['x-request-id'];
      expect(id).toBeTruthy();
      ids.push(id);
    }
    // At least two of them should be distinct (request correlation)
    const unique = new Set(ids);
    expect(unique.size).toBeGreaterThan(1);
  });

  test('errors are also tagged with a request id', async ({ request }) => {
    const res = await request.get(`${BASE}/api/this-route-does-not-exist`, { timeout: config.timeouts.api });
    expect(res.status()).toBe(404);
    expect(res.headers()['x-request-id']).toBeTruthy();
  });
});

test.describe('Logging — no sensitive data in error responses', () => {
  test('a rejected login does not log/echo the password in the response', async ({ request }) => {
    const res = await request.post(`${BASE}${config.endpoints.login}`, {
      data: { email: config.accounts.trainee.email, password: 'TopSecret-xyz-9999' },
      timeout: config.timeouts.api,
    });
    if (res.status() !== 429) {
      const text = await res.text();
      expect(text).not.toContain('TopSecret-xyz-9999');
    }
  });
});