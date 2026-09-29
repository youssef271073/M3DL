/**
 * Smoke Test — verifies the application is running and responsive.
 * Uses the Page Object Model and central configuration.
 */
const { test, expect } = require('@playwright/test');
const config = require('./config');
const { AuthPage } = require('./pages/AuthPage');

test.describe('Smoke Test — Application Health', () => {

  test('should verify the API is running and responsive', async ({ request }) => {
    const response = await request.get(`${config.baseURL}${config.endpoints.health}`);
    expect(response.status()).toBe(200);

    const body = await response.json();
    expect(body.success).toBe(true);
    expect(body.message).toBe('healthy');
    expect(body.data).toBeDefined();
    expect(body.data.time).toBeDefined();
  });

  test('should verify the landing page (root) loads with M3DL branding', async ({ request }) => {
    const response = await request.get(config.baseURL);
    expect(response.status()).toBe(200);

    const body = await response.json();
    expect(body.message).toBeDefined();

    // Verify M3DL branding appears in the response
    const message = body.message.toLowerCase();
    const hasBranding = message.includes('m3dl') || message.includes('معضل') || message.includes('م3ضل');
    expect(hasBranding).toBeTruthy();
  });

  test('should return 404 for unknown routes', async ({ request }) => {
    const response = await request.get(`${config.baseURL}/api/nonexistent-route`);
    expect(response.status()).toBe(404);

    const body = await response.json();
    expect(body.success).toBe(false);
    expect(body.message).toBeDefined();
  });

});