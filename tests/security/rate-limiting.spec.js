/**
 * Rate-limiting security tests.
 * Verifies the API enforces request limits (returns 429) and does not crash
 * under a burst of requests.
 */
const { test, expect } = require('@playwright/test');
const config = require('../config');

const BASE = config.baseURL;

test.describe('Rate limiting', () => {
  test('burst of register requests eventually returns 429', async ({ request }) => {
    let saw429 = false;
    const statuses = [];
    // registerLimiter: max 5 per minute per IP
    for (let i = 0; i < 8; i++) {
      const res = await request.post(`${BASE}${config.endpoints.register}`, {
        data: {
          name: 'Rate Test',
          email: `ratetest_${i}_${Date.now()}@m3dl.com`,
          password: 'RateTest123!',
          role: 'trainee',
          acceptedTerms: true,
        },
        timeout: config.timeouts.api,
      });
      statuses.push(res.status());
      if (res.status() === 429) saw429 = true;
    }
    expect(statuses.some(s => s === 429), `expected a 429 in ${statuses.join(',')}`).toBe(true);
  });

  test('rate-limited responses use the standard error envelope', async ({ request }) => {
    let rateLimited = false;
    for (let i = 0; i < 8; i++) {
      const res = await request.post(`${BASE}${config.endpoints.register}`, {
        data: { name: 'x', email: `x${i}${Date.now()}@m3dl.com`, password: 'Pass123!', role: 'trainee', acceptedTerms: true },
        timeout: config.timeouts.api,
      });
      if (res.status() === 429) {
        rateLimited = true;
        const body = await res.json();
        expect(body.success).toBe(false);
        expect(typeof body.message).toBe('string');
        break;
      }
    }
    expect(rateLimited).toBe(true);
  });

  test('an unauthenticated burst does not 500 (server stays up)', async ({ request }) => {
    const codes = [];
    for (let i = 0; i < 6; i++) {
      const res = await request.get(`${BASE}/api/health`, { timeout: config.timeouts.api });
      codes.push(res.status());
    }
    expect(codes.every(c => c < 500)).toBe(true);
  });
});