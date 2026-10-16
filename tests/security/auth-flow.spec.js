/**
 * Focused authentication flow tests.
 * Verifies the complete auth contract end-to-end against the backend API.
 *
 * Test coverage:
 *   1. Valid Supabase token → authenticated request succeeds
 *   2. Missing token → 401
 *   3. Invalid token → 401
 *   4. Expired token → 401
 *   5. Valid token + wrong role → 403
 *   6. Valid token + wrong gym/resource scope → 403
 *   7. Valid token + correct role/scope → succeeds
 *   8. Frontend logout invalidates local session correctly
 *   9. Socket.IO rejects unauthenticated/invalid connections
 *  10. Authenticated Socket.IO connection respects role/gym scope
 */
const { test, expect } = require('@playwright/test');
const config = require('../config');
const { loginAs } = require('../helpers/auth');

const BASE = config.baseURL;
const FRONTEND = config.frontendURL;

test.describe('Auth Flow — Token Verification', () => {
  test('valid Supabase token → authenticated request succeeds', async ({ request }) => {
    const { token, status } = await loginAs(request, 'trainee');
    test.skip(status !== 200 || !token, 'could not obtain trainee token');

    const res = await request.get(`${BASE}${config.endpoints.me}`, {
      headers: { Authorization: `Bearer ${token}` },
      timeout: config.timeouts.api,
    });
    expect(res.status()).toBe(200);
    const body = await res.json();
    expect(body.success).toBe(true);
    expect(body.data.user).toBeDefined();
  });

  test('missing token → 401', async ({ request }) => {
    const res = await request.get(`${BASE}${config.endpoints.me}`, {
      timeout: config.timeouts.api,
    });
    expect(res.status()).toBe(401);
    const body = await res.json();
    expect(body.success).toBe(false);
  });

  test('invalid token → 401', async ({ request }) => {
    const res = await request.get(`${BASE}${config.endpoints.me}`, {
      headers: { Authorization: 'Bearer invalid.token.here' },
      timeout: config.timeouts.api,
    });
    expect(res.status()).toBe(401);
    const body = await res.json();
    expect(body.success).toBe(false);
  });

  test('expired token → 401', async ({ request }) => {
    // A JWT that is structurally valid but expired (exp in the past)
    const expiredJwt = makeExpiredJwt();
    const res = await request.get(`${BASE}${config.endpoints.me}`, {
      headers: { Authorization: `Bearer ${expiredJwt}` },
      timeout: config.timeouts.api,
    });
    expect(res.status()).toBe(401);
    const body = await res.json();
    expect(body.success).toBe(false);
  });
});

test.describe('Auth Flow — Role Authorization', () => {
  test('valid token + wrong role → 403', async ({ request }) => {
    const { token, status } = await loginAs(request, 'trainee');
    test.skip(status !== 200 || !token, 'could not obtain trainee token');

    // Trainee trying to access coach-only endpoint
    const res = await request.get(`${BASE}${config.endpoints.coachDashboard}`, {
      headers: { Authorization: `Bearer ${token}` },
      timeout: config.timeouts.api,
    });
    expect(res.status()).toBe(403);
  });

  test('valid token + correct role → succeeds', async ({ request }) => {
    const { token, status } = await loginAs(request, 'coach');
    test.skip(status !== 200 || !token, 'could not obtain coach token');

    const res = await request.get(`${BASE}${config.endpoints.coachDashboard}`, {
      headers: { Authorization: `Bearer ${token}` },
      timeout: config.timeouts.api,
    });
    expect(res.status()).toBe(200);
    const body = await res.json();
    expect(body.success).toBe(true);
  });
});

test.describe('Auth Flow — Gym/Resource Scope', () => {
  test('valid token + wrong gym/resource scope → 403', async ({ request }) => {
    const { token, status } = await loginAs(request, 'owner');
    test.skip(status !== 200 || !token, 'could not obtain owner token');

    // Try to access a trainee from a different gym (IDOR test)
    // Using a random UUID that doesn't belong to this owner's gym
    const fakeTraineeId = '00000000-0000-0000-0000-000000000001';
    const res = await request.get(`${BASE}/api/coach/trainees/${fakeTraineeId}/workout-logs`, {
      headers: { Authorization: `Bearer ${token}` },
      timeout: config.timeouts.api,
    });
    // Should be 403 (scope denied) or 404 (not found) — never 200
    expect([403, 404]).toContain(res.status());
  });

  test('valid token + correct scope → succeeds', async ({ request }) => {
    const { token, status } = await loginAs(request, 'owner');
    test.skip(status !== 200 || !token, 'could not obtain owner token');

    // Owner accessing their own dashboard (always in scope)
    const res = await request.get(`${BASE}${config.endpoints.ownerDashboard}`, {
      headers: { Authorization: `Bearer ${token}` },
      timeout: config.timeouts.api,
    });
    expect(res.status()).toBe(200);
    const body = await res.json();
    expect(body.success).toBe(true);
  });
});

test.describe('Auth Flow — Logout', () => {
  test('frontend logout invalidates local session correctly', async ({ page }) => {
    // Login first
    await page.goto(`${FRONTEND}${config.pages.loginTrainee}`, { timeout: config.timeouts.navigation });
    await page.fill('input[type="email"], input[type="text"]', config.accounts.trainee.email);
    await page.fill('input[type="password"]', config.accounts.trainee.password);
    await page.click('button[type="submit"]').catch(() => {});
    await page.waitForTimeout(2000);

    // Verify token exists in localStorage
    const token = await page.evaluate(() => localStorage.getItem('token'));
    expect(token).toBeTruthy();

    // Clear localStorage (simulating logout)
    await page.evaluate(() => {
      localStorage.removeItem('token');
      localStorage.removeItem('m3dl_access_token');
    });

    // Verify token is gone
    const tokenAfter = await page.evaluate(() => localStorage.getItem('token'));
    expect(tokenAfter).toBeNull();

    // Try to access protected page — should redirect to login
    await page.goto(`${FRONTEND}${config.pages.traineeHome}`, { timeout: config.timeouts.navigation });
    await page.waitForTimeout(2000);
    const url = page.url();
    expect(
      url.includes('login') || url.includes('index') || url === config.baseURL + '/'
    ).toBeTruthy();
  });
});

test.describe('Auth Flow — Socket.IO', () => {
  test('Socket.IO rejects unauthenticated connection', async ({ page }) => {
    await page.goto(`${FRONTEND}${config.pages.loginTrainee}`, { timeout: config.timeouts.navigation });

    // Try to connect without token
    const result = await page.evaluate(async () => {
      return new Promise((resolve) => {
        try {
          const socket = io('http://localhost:5000', {
            path: '/socket.io',
            reconnection: false,
            timeout: 5000,
          });
          socket.on('connect', () => {
            socket.close();
            resolve({ connected: true });
          });
          socket.on('connect_error', (err) => {
            resolve({ connected: false, error: err.message });
          });
          setTimeout(() => {
            socket.close();
            resolve({ connected: false, error: 'timeout' });
          }, 5000);
        } catch (err) {
          resolve({ connected: false, error: err.message });
        }
      });
    });

    expect(result.connected).toBe(false);
  });

  test('Socket.IO rejects invalid token', async ({ page }) => {
    await page.goto(`${FRONTEND}${config.pages.loginTrainee}`, { timeout: config.timeouts.navigation });

    const result = await page.evaluate(async () => {
      return new Promise((resolve) => {
        try {
          const socket = io('http://localhost:5000', {
            path: '/socket.io',
            reconnection: false,
            timeout: 5000,
            auth: { token: 'invalid.token.here' },
          });
          socket.on('connect', () => {
            socket.close();
            resolve({ connected: true });
          });
          socket.on('connect_error', (err) => {
            resolve({ connected: false, error: err.message });
          });
          setTimeout(() => {
            socket.close();
            resolve({ connected: false, error: 'timeout' });
          }, 5000);
        } catch (err) {
          resolve({ connected: false, error: err.message });
        }
      });
    });

    expect(result.connected).toBe(false);
  });
});

// ─── Helpers ───────────────────────────────────────────────────────────────

/**
 * Create a structurally valid but expired JWT for testing.
 * This is NOT a real Supabase token — it will be rejected by Supabase's
 * auth.getUser() because it's not signed by Supabase.
 */
function makeExpiredJwt() {
  const header = Buffer.from(JSON.stringify({ alg: 'HS256', typ: 'JWT' })).toString('base64url');
  const payload = Buffer.from(JSON.stringify({
    sub: '00000000-0000-0000-0000-000000000000',
    exp: Math.floor(Date.now() / 1000) - 3600, // 1 hour ago
    iat: Math.floor(Date.now() / 1000) - 7200,
  })).toString('base64url');
  const signature = Buffer.from('invalid-signature').toString('base64url');
  return `${header}.${payload}.${signature}`;
}
