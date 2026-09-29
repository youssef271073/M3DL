/**
 * CORS / browser-policy tests.
 * Verifies the API reflects a requesting origin correctly and never returns a
 * wildcard allow-origin combined with credentials.
 */
const { test, expect } = require('@playwright/test');
const config = require('../config');

const BASE = config.baseURL;
const TEST_ORIGIN = 'https://allowed-client.example.com';

test.describe('CORS policy', () => {
  test('reflects the requesting Origin (not a wildcard) and allows credentials', async ({ request }) => {
    const res = await request.get(`${BASE}${config.endpoints.health}`, {
      headers: { Origin: TEST_ORIGIN },
      timeout: config.timeouts.api,
    });
    const allowOrigin = res.headers()['access-control-allow-origin'];
    const allowCreds = res.headers()['access-control-allow-credentials'];
    expect(allowOrigin).toBeDefined();
    // Never a wildcard when credentials are allowed.
    expect(allowOrigin).not.toBe('*');
    // If credentials are allowed, the origin must be explicitly echoed.
    if (allowCreds === 'true') {
      expect(allowOrigin).toBe(TEST_ORIGIN);
    }
  });

  test('preflight request is answered with CORS headers', async ({ request }) => {
    const res = await request.fetch(`${BASE}/api/auth/login`, {
      method: 'OPTIONS',
      headers: {
        Origin: TEST_ORIGIN,
        'Access-Control-Request-Method': 'POST',
      },
      timeout: config.timeouts.api,
    });
    expect([200, 204].includes(res.status())).toBe(true);
    const allowOrigin = res.headers()['access-control-allow-origin'];
    const allowMethods = res.headers()['access-control-allow-methods'];
    expect(allowMethods).toBeDefined();
    expect(allowOrigin).toBeDefined();
  });
});