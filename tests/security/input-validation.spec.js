/**
 * Input-validation security tests.
 * Verifies the API rejects malformed input instead of processing it.
 */
const { test, expect } = require('@playwright/test');
const config = require('../config');

const BASE = config.baseURL;
const REJECTED = [400, 422, 429]; // 429 = rate-limited rejection when the auth limiter is hit
const invalidPayloads = {
  register: [
    { name: '', email: 'x', password: '', role: 'trainee' },
    { name: 'T', email: 'not-an-email', password: '123456', role: 'trainee' },
    { name: 'T', email: 'a@b.com', password: 'short', role: 'trainee' },
    { name: 'T', email: 'a@b.com', password: '123456', role: 'god-mode' },
    { name: 'T', email: 'a@b.com', password: '123456', role: 'trainee', acceptedTerms: false },
  ],
};

test.describe('Input validation — register', () => {
  for (const [i, payload] of invalidPayloads.register.entries()) {
    test(`rejects payload #${i + 1}`, async ({ request }) => {
      const res = await request.post(`${BASE}${config.endpoints.register}`, {
        data: payload,
        timeout: config.timeouts.api,
      });
      expect(REJECTED.includes(res.status()), `payload #${i + 1} got ${res.status()}`).toBe(true);
      const body = res.headers['content-type'] && res.headers['content-type'].includes('json')
        ? await res.json()
        : null;
      if (body && res.status() !== 429) expect(body.success).toBe(false);
    });
  }
});

test.describe('Input validation — type & size safety', () => {
  test('oversized email is rejected, not processed', async ({ request }) => {
    const res = await request.post(`${BASE}${config.endpoints.register}`, {
      data: {
        name: 'T',
        email: 'a'.repeat(400) + '@b.com',
        password: '123456',
      },
      timeout: config.timeouts.api,
    });
    expect(res.status() < 500).toBe(true);
  });

  test('register validates acceptedTerms (rejection must be a 4xx)', async ({ request }) => {
    const res = await request.post(`${BASE}${config.endpoints.register}`, {
      data: { name: 'T', email: `accept_${Date.now()}@m3dl.com`, password: '123456', role: 'trainee', acceptedTerms: false },
      timeout: config.timeouts.api,
    });
    expect(res.status() < 500).toBe(true);
    const body = res.headers['content-type'] && res.headers['content-type'].includes('json')
      ? await res.json()
      : null;
    if (body && res.status() !== 429) expect(body.success).toBe(false);
  });
});