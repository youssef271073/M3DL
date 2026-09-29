/**
 * Error-handling security tests.
 * Verifies that the API returns consistent, non-leaking error shapes
 * and never crashes under malformed input.
 */
const { test, expect } = require('@playwright/test');
const config = require('../config');

const BASE = config.baseURL;

test.describe('Error handling — unknown routes', () => {
  test('unknown API route returns 404 JSON', async ({ request }) => {
    const res = await request.get(`${BASE}/api/definitely-not-a-route`, { timeout: config.timeouts.api });
    expect(res.status()).toBe(404);
    const body = await res.json();
    expect(body.success).toBe(false);
    expect(typeof body.message).toBe('string');
  });

  test('unknown nested resource returns 404', async ({ request }) => {
    const res = await request.get(`${BASE}/api/users/99999999`, { timeout: config.timeouts.api });
    expect([401, 403, 404].includes(res.status())).toBe(true);
  });
});

test.describe('Error handling — malformed input', () => {
  test('malformed JSON body is handled gracefully (no 500 stack leak)', async ({ request }) => {
    // Use a non-auth, non-rate-limited endpoint so we genuinely exercise the JSON parser.
    const res = await request.post(`${BASE}/api/pricing/calculate`, {
      data: '{"packageId": "broken json', // intentionally malformed
      headers: { 'Content-Type': 'application/json' },
      timeout: config.timeouts.api,
    });
    expect([400, 415, 422].includes(res.status()), `got ${res.status()}`).toBe(true);
    const body = await res.json();
    expect(body.success).toBe(false);
    expect(typeof body.message).toBe('string');
    const text = JSON.stringify(body);
    // stack traces / db internals must not leak
    expect(text.toLowerCase()).not.toContain('at databas');
    expect(text.toLowerCase()).not.toMatch(/node_modules[\W]/);
  });

  test('oversized or unexpected content is rejected rather than crashing', async ({ request }) => {
    const res = await request.post(`${BASE}/api/auth/login`, {
      data: { email: 'a@b.com', password: 'x'.repeat(100000) },
      timeout: config.timeouts.api,
    });
    // Should be a 4xx, definitely not 5xx.
    expect(res.status() < 500).toBe(true);
  });
});

test.describe('Error handling — consistent error envelope', () => {
  test('failed operations always include success:false + message', async ({ request }) => {
    const targets = [
      ['POST', config.endpoints.login, { email: '', password: '' }],
      ['POST', config.endpoints.register, { email: 'bad', password: '123' }],
    ];
    for (const [method, path, data] of targets) {
      const res = await request[method.toLowerCase()](`${BASE}${path}`, { data, timeout: config.timeouts.api });
      // Rate-limited responses still carry the same envelope shape.
      const body = await res.json();
      expect(body).toHaveProperty('success');
      expect(body).toHaveProperty('message');
      if (res.status() >= 400) {
        expect(body.success).toBe(false);
      }
    }
  });
});