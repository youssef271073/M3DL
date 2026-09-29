/**
 * Session / token security tests.
 * Verifies that malformed, empty, or foreign tokens are rejected.
 */
const { test, expect } = require('@playwright/test');
const config = require('../config');

const BASE = config.baseURL;

const protectedEndpoints = [
  config.endpoints.me,
  config.endpoints.traineeSubscription,
  config.endpoints.coachDashboard,
  config.endpoints.traineePlan,
];

test.describe('Token rejection', () => {
  for (const ep of protectedEndpoints) {
    test(`endpoint ${ep} rejects a garbage token`, async ({ request }) => {
      const res = await request.get(`${BASE}${ep}`, {
        headers: { Authorization: 'Bearer not.a.valid.token' },
        timeout: config.timeouts.api,
      });
      expect([401, 403].includes(res.status()), `got ${res.status()}`).toBe(true);
    });
  }

  test('empty Bearer token is rejected', async ({ request }) => {
    const res = await request.get(`${BASE}${config.endpoints.me}`, {
      headers: { Authorization: 'Bearer ' },
      timeout: config.timeouts.api,
    });
    expect([400, 401, 403].includes(res.status())).toBe(true);
  });
});