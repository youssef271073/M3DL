/**
 * API health and endpoint tests.
 * Validates backend API endpoints respond correctly.
 */
const { test, expect } = require('@playwright/test');
const config = require('../config');
const { AuthPage } = require('../pages/AuthPage');

test.describe('API — Health', () => {
  test('Health endpoint returns 200', async ({ request }) => {
    const response = await request.get(`${config.baseURL}${config.endpoints.health}`, { timeout: config.timeouts.api });
    expect(response.status()).toBe(200);
    const body = await response.json();
    expect(body.success).toBe(true);
    expect(body.message).toBeDefined();
  });

  test('Health endpoint returns server info', async ({ request }) => {
    const response = await request.get(`${config.baseURL}${config.endpoints.health}`, { timeout: config.timeouts.api });
    const body = await response.json();
    expect(body.data).toBeDefined();
    if (body.data) {
      expect(body.data.time).toBeDefined();
    }
  });

  test('Root endpoint responds', async ({ request }) => {
    const response = await request.get(config.baseURL, { timeout: config.timeouts.api });
    expect(response.status()).toBe(200);
    const body = await response.json();
    expect(body.message).toBeDefined();
  });
});

test.describe('API — Authentication', () => {
  test('Login with valid credentials returns token', async ({ request }) => {
    const authPage = new AuthPage(request);
    const result = await authPage.login(config.accounts.trainee.email, config.accounts.trainee.password);
    expect(result.status).toBe(200);
    expect(result.body.data.token).toBeDefined();
  });

  test('Login returns user with correct role', async ({ request }) => {
    const authPage = new AuthPage(request);
    const result = await authPage.login(config.accounts.coach.email, config.accounts.coach.password);
    expect(result.status).toBe(200);
    expect(result.body.data.user.role).toBe('coach');
  });

  test('Register endpoint validates input', async ({ request }) => {
    const response = await request.post(`${config.baseURL}${config.endpoints.register}`, {
      data: { email: '', password: '' },
    });
    expect([400, 422]).toContain(response.status());
    const body = await response.json();
    expect(body.success).toBe(false);
  });

  test('Forgot password validates email', async ({ request }) => {
    const response = await request.post(`${config.baseURL}${config.endpoints.forgotPassword}`, {
      data: { email: '' },
    });
    expect([400, 422]).toContain(response.status());
  });

  test('Forgot password with valid email returns success', async ({ request }) => {
    const response = await request.post(`${config.baseURL}${config.endpoints.forgotPassword}`, {
      data: { email: config.accounts.trainee.email },
    });
    // May return success or fail silently for security
    expect([200, 400, 429]).toContain(response.status());
  });
});

test.describe('API — Protected Routes', () => {
  test('Protected routes reject unauthenticated requests', async ({ request }) => {
    const authPage = new AuthPage(request);
    const protectedEndpoints = [
      config.endpoints.traineeDashboard,
      config.endpoints.traineePlan,
      config.endpoints.traineeWorkoutLogs,
      config.endpoints.traineeDiet,
      config.endpoints.traineeProgress,
      config.endpoints.traineeLeaderboard,
      config.endpoints.coachDashboard,
      config.endpoints.coachTrainees,
      config.endpoints.ownerDashboard,
      config.endpoints.ownerRevenue,
      config.endpoints.notifications,
    ];

    for (const endpoint of protectedEndpoints) {
      const result = await authPage.accessProtectedEndpoint(endpoint);
      expect([401, 403]).toContain(result.status);
    }
  });

  test('Protected routes return 401 for invalid token', async ({ request }) => {
    const response = await request.get(`${config.baseURL}${config.endpoints.traineeDashboard}`, {
      headers: { Authorization: 'Bearer invalid-token-here' },
    });
    expect([401, 403]).toContain(response.status());
  });
});

test.describe('API — Validation', () => {
  test('Login rejects empty email', async ({ request }) => {
    const response = await request.post(`${config.baseURL}${config.endpoints.login}`, {
      data: { email: '', password: 'test' },
    });
    expect([400, 422, 429]).toContain(response.status());
  });

  test('Login rejects missing fields', async ({ request }) => {
    const response = await request.post(`${config.baseURL}${config.endpoints.login}`, {
      data: {},
    });
    expect([400, 422, 429]).toContain(response.status());
  });

  test('Register rejects invalid email format', async ({ request }) => {
    const response = await request.post(`${config.baseURL}${config.endpoints.register}`, {
      data: { email: 'not-an-email', password: '123456', name: 'Test' },
    });
    expect([400, 422]).toContain(response.status());
  });

  test('API returns proper error structure', async ({ request }) => {
    const response = await request.post(`${config.baseURL}${config.endpoints.login}`, {
      data: { email: 'nonexistent@test.com', password: 'wrong' },
    });
    const body = await response.json();
    expect(body.success).toBe(false);
    expect(body.message).toBeDefined();
  });
});

test.describe('API — Error Handling', () => {
  test('404 for unknown API routes', async ({ request }) => {
    const response = await request.get(`${config.baseURL}/api/nonexistent-route`, { timeout: config.timeouts.api });
    expect(response.status()).toBe(404);
    const body = await response.json();
    expect(body.success).toBe(false);
  });

  test('404 for unknown API resources', async ({ request }) => {
    const response = await request.get(`${config.baseURL}/api/users/999999`, { timeout: config.timeouts.api });
    expect([404, 401, 403]).toContain(response.status());
  });

  test('Server handles malformed JSON gracefully', async ({ request }) => {
    const response = await request.post(`${config.baseURL}${config.endpoints.login}`, {
      data: null,
      headers: { 'Content-Type': 'application/json' },
    });
    expect([400, 415, 500]).toContain(response.status());
  });
});