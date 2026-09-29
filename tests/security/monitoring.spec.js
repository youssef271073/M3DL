/**
 * Monitoring / uptime tests.
 * Verifies the health/monitoring endpoints and that the API is responsive.
 */
const { test, expect } = require('@playwright/test');
const config = require('../config');

const BASE = config.baseURL;

test.describe('Monitoring — health endpoint', () => {
  test('health returns 200 with success + message + timestamp', async ({ request }) => {
    const res = await request.get(`${BASE}${config.endpoints.health}`, { timeout: config.timeouts.api });
    expect(res.status()).toBe(200);
    const body = await res.json();
    expect(body.success).toBe(true);
    expect(typeof body.message).toBe('string');
    expect(body.data.time).toBeDefined();
    const t = new Date(body.data.time);
    expect(t.toString()).not.toBe('Invalid Date');
  });

  test('health responds in a timely manner (< 5s)', async ({ request }) => {
    const start = Date.now();
    const res = await request.get(`${BASE}${config.endpoints.health}`, { timeout: config.timeouts.api });
    const elapsed = Date.now() - start;
    expect(res.status()).toBe(200);
    expect(elapsed).toBeLessThan(5000);
  });
});

test.describe('Monitoring — root status beacon', () => {
  test('root path advertises service status', async ({ request }) => {
    const res = await request.get(`${BASE}/`, { timeout: config.timeouts.api });
    expect(res.status()).toBe(200);
    const body = await res.json();
    expect(body.message || body.status).toBeDefined();
  });
});