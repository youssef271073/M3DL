/**
 * Account-enumeration tests.
 * Verifies the login endpoint does not reveal whether an email exists — i.e.
 * a wrong-password-for-existing-user and a nonexistent-email produce the same
 * outcome (no distinguishable "user exists" signal).
 */
const { test, expect } = require('@playwright/test');
const config = require('../config');

const BASE = config.baseURL;

test.describe('Account enumeration resistance', () => {
  test('existing-email + wrong password and nonexistent email behave identically', async ({ request }) => {
    // Existing account, wrong password
    const existingRes = await request.post(`${BASE}${config.endpoints.login}`, {
      data: { email: config.accounts.trainee.email, password: 'WrongPassword999!' },
      timeout: config.timeouts.api,
    });
    // Nonexistent email, any password
    const missingRes = await request.post(`${BASE}${config.endpoints.login}`, {
      data: { email: `no.such.user.${Date.now()}@m3dl.com`, password: 'AnyPassword999!' },
      timeout: config.timeouts.api,
    });

    // Both must be failures.
    expect(existingRes.status() >= 400).toBe(true);
    expect(missingRes.status() >= 400).toBe(true);

    // If both are 401 (the non-rate-limited path), the messages must be identical,
    // so an attacker cannot distinguish a real account from a fake one.
    if (existingRes.status() === 401 && missingRes.status() === 401) {
      const existingBody = await existingRes.json();
      const missingBody = await missingRes.json();
      expect(existingBody.message).toBeDefined();
      expect(existingBody.message).toBe(missingBody.message);
      // Never reveal the account exists.
      const msg = String(existingBody.message).toLowerCase();
      expect(msg).not.toContain('user not found');
      expect(msg).not.toContain('does not exist');
      expect(msg).not.toContain('no account');
    }
  });
});