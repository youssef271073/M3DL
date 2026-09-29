/**
 * Authorization / Role-Based Access Control tests.
 * Verifies that an authenticated user cannot access resources outside their role.
 */
const { test, expect } = require('@playwright/test');
const config = require('../config');

const BASE = config.baseURL;

async function login(request, role) {
  const acct = config.accounts[role];
  if (!acct) return { token: null, status: 400 };
  const res = await request.post(`${BASE}${config.endpoints.login}`, {
    data: { email: acct.email, password: acct.password },
    timeout: config.timeouts.api,
  });
  const body = res.status() === 200 ? await res.json() : {};
  return { token: body.data?.token, status: res.status() };
}

test.describe('Authorization — role gating', () => {
  test('trainee cannot access the coach dashboard', async ({ request }) => {
    const { token, status } = await login(request, 'trainee');
    test.skip(status !== 200 || !token, 'could not obtain trainee token');
    const res = await request.get(`${BASE}${config.endpoints.coachDashboard}`, {
      headers: { Authorization: `Bearer ${token}` },
      timeout: config.timeouts.api,
    });
    expect(res.status()).toBe(403);
  });

  test('trainee cannot access the owner dashboard', async ({ request }) => {
    const { token } = await login(request, 'trainee');
    test.skip(!token, 'could not obtain trainee token');
    const res = await request.get(`${BASE}${config.endpoints.ownerDashboard}`, {
      headers: { Authorization: `Bearer ${token}` },
      timeout: config.timeouts.api,
    });
    expect([401, 403].includes(res.status())).toBe(true);
  });

  test('coach cannot access the owner dashboard', async ({ request }) => {
    const { token } = await login(request, 'coach');
    test.skip(!token, 'could not obtain coach token');
    const res = await request.get(`${BASE}${config.endpoints.ownerDashboard}`, {
      headers: { Authorization: `Bearer ${token}` },
      timeout: config.timeouts.api,
    });
    expect([401, 403].includes(res.status())).toBe(true);
  });

  test('coach cannot access trainee-only subscription data', async ({ request }) => {
    const { token } = await login(request, 'coach');
    test.skip(!token, 'could not obtain coach token');
    const res = await request.get(`${BASE}${config.endpoints.traineeSubscription}`, {
      headers: { Authorization: `Bearer ${token}` },
      timeout: config.timeouts.api,
    });
    expect([401, 403].includes(res.status())).toBe(true);
  });
});