/**
 * File-upload security tests.
 * Verifies that image-upload endpoints reject non-image types, oversized files,
 * and missing files — and that failures are returned as proper 4xx, not 500.
 */
const { test, expect } = require('@playwright/test');
const config = require('../config');

const BASE = config.baseURL;

async function login(request) {
  const acct = config.accounts.trainee;
  const res = await request.post(`${BASE}${config.endpoints.login}`, {
    data: { email: acct.email, password: acct.password },
    timeout: config.timeouts.api,
  });
  const body = res.status() === 200 ? await res.json() : {};
  return body.data?.token;
}

test.describe('File upload — image validation', () => {
  const AVATAR_ROUTE = `${BASE}/api/upload/avatar`;

  test('non-image file is rejected with 400', async ({ request }) => {
    const token = await login(request);
    test.skip(!token, 'could not obtain trainee token');
    const res = await request.post(AVATAR_ROUTE, {
      headers: { Authorization: `Bearer ${token}` },
      multipart: {
        avatar: { name: 'evil.txt', mimeType: 'text/plain', buffer: Buffer.from('this is not an image') },
      },
      timeout: config.timeouts.api,
    });
    expect([400, 413].includes(res.status()), `got ${res.status()}`).toBe(true);
  });

  test('oversized image is rejected (413 or 400), not 500', async ({ request }) => {
    const token = await login(request);
    test.skip(!token, 'could not obtain trainee token');
    const big = Buffer.alloc(11 * 1024 * 1024, 1); // 11MB > 10MB limit (Fix #10)
    const res = await request.post(AVATAR_ROUTE, {
      headers: { Authorization: `Bearer ${token}` },
      multipart: {
        avatar: { name: 'big.jpg', mimeType: 'image/jpeg', buffer: big },
      },
      timeout: config.timeouts.api,
    });
    expect([400, 413].includes(res.status()), `got ${res.status()}`).toBe(true);
  });

  test('missing file is rejected with 400', async ({ request }) => {
    const token = await login(request);
    test.skip(!token, 'could not obtain trainee token');
    const res = await request.post(AVATAR_ROUTE, {
      headers: { Authorization: `Bearer ${token}` },
      multipart: {},
      timeout: config.timeouts.api,
    });
    expect(res.status()).toBe(400);
  });
});