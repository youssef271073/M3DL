/**
 * Authentication helpers for E2E tests.
 * Provides reusable functions for login, token management, and authenticated requests.
 */
const config = require('../config');

/**
 * Log in as a specific role and return the auth token and user data.
 * @param {import('@playwright/test').APIRequestContext} request - Playwright API request context
 * @param {string} role - One of: 'owner', 'coach', 'trainee', 'superOwner', 'invalid'
 * @returns {Promise<{token: string|null, user: object|null, response: object}>}
 */
async function loginAs(request, role) {
  const account = config.accounts[role];
  if (!account) {
    throw new Error(`Unknown role: ${role}. Valid roles: owner, coach, trainee, superOwner, invalid`);
  }

  const response = await request.post(`${config.baseURL}${config.endpoints.login}`, {
    data: {
      email: account.email,
      password: account.password,
    },
  });

  const body = await response.json();

  if (body.success && body.data?.token) {
    return {
      token: body.data.token,
      user: body.data.user || null,
      response: body,
    };
  }

  return {
    token: null,
    user: null,
    response: body,
  };
}

/**
 * Create an authenticated request context with a bearer token.
 * @param {import('@playwright/test').APIRequestContext} request - Playwright API request context
 * @param {string} token - JWT bearer token
 * @returns {object} - An object with get, post, put, delete methods that include auth headers
 */
function authenticatedRequest(request, token) {
  const headers = {
    Authorization: `Bearer ${token}`,
    'Content-Type': 'application/json',
  };

  return {
    get: async (url, options = {}) => {
      return request.get(url, { ...options, headers: { ...headers, ...options.headers } });
    },
    post: async (url, options = {}) => {
      return request.post(url, { ...options, headers: { ...headers, ...options.headers } });
    },
    put: async (url, options = {}) => {
      return request.put(url, { ...options, headers: { ...headers, ...options.headers } });
    },
    delete: async (url, options = {}) => {
      return request.delete(url, { ...options, headers: { ...headers, ...options.headers } });
    },
  };
}

/**
 * Verify that a response has the expected success shape.
 * @param {object} body - Parsed JSON response body
 * @param {boolean} [expectSuccess=true] - Whether to expect success
 */
function expectSuccess(body, expectSuccess = true) {
  if (expectSuccess) {
    expect(body.success).toBe(true);
  } else {
    expect(body.success).toBe(false);
  }
}

/**
 * Verify that a response contains an error message.
 * @param {object} body - Parsed JSON response body
 * @param {number} [statusCode] - Expected HTTP status code
 */
function expectError(body, statusCode) {
  expect(body.success).toBe(false);
  expect(body.message).toBeDefined();
  if (statusCode) {
    expect(body.statusCode || body.code).toBe(statusCode);
  }
}

module.exports = {
  loginAs,
  authenticatedRequest,
  expectSuccess,
  expectError,
};