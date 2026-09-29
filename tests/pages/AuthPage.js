/**
 * AuthPage — Page Object Model for authentication endpoints.
 * Encapsulates all auth-related API interactions.
 */
const config = require('../config');

class AuthPage {
  /**
   * @param {import('@playwright/test').APIRequestContext} request - Playwright API request context
   */
  constructor(request) {
    this.request = request;
    this.baseURL = config.baseURL;
  }

  /**
   * Log in with email and password.
   * @param {string} email
   * @param {string} password
   * @returns {Promise<{status: number, body: object}>}
   */
  async login(email, password) {
    const response = await this.request.post(`${this.baseURL}${config.endpoints.login}`, {
      data: { email, password },
    });
    return {
      status: response.status(),
      body: await response.json(),
    };
  }

  /**
   * Get current user profile.
   * @param {string} token - JWT bearer token
   * @returns {Promise<{status: number, body: object}>}
   */
  async getMe(token) {
    const response = await this.request.get(`${this.baseURL}${config.endpoints.me}`, {
      headers: { Authorization: `Bearer ${token}` },
    });
    return {
      status: response.status(),
      body: await response.json(),
    };
  }

  /**
   * Register a new user.
   * @param {object} userData - Registration data
   * @returns {Promise<{status: number, body: object}>}
   */
  async register(userData) {
    const response = await this.request.post(`${this.baseURL}${config.endpoints.register}`, {
      data: userData,
    });
    return {
      status: response.status(),
      body: await response.json(),
    };
  }

  /**
   * Request password reset (forgot password).
   * @param {string} email
   * @returns {Promise<{status: number, body: object}>}
   */
  async forgotPassword(email) {
    const response = await this.request.post(`${this.baseURL}${config.endpoints.forgotPassword}`, {
      data: { email },
    });
    return {
      status: response.status(),
      body: await response.json(),
    };
  }

  /**
   * Update user profile.
   * @param {string} token - JWT bearer token
   * @param {object} profileData - Profile fields to update
   * @returns {Promise<{status: number, body: object}>}
   */
  async updateProfile(token, profileData) {
    const response = await this.request.put(`${this.baseURL}${config.endpoints.updateProfile}`, {
      headers: { Authorization: `Bearer ${token}` },
      data: profileData,
    });
    return {
      status: response.status(),
      body: await response.json(),
    };
  }

  /**
   * Access a protected endpoint without authentication.
   * @param {string} endpoint - API endpoint path
   * @returns {Promise<{status: number, body: object}>}
   */
  async accessProtectedEndpoint(endpoint) {
    const response = await this.request.get(`${this.baseURL}${endpoint}`);
    return {
      status: response.status(),
      body: await response.json(),
    };
  }

  /**
   * Extract token from a successful login response.
   * @param {object} loginResponse - The response from login()
   * @returns {string|null}
   */
  static extractToken(loginResponse) {
    if (loginResponse.body.success && loginResponse.body.data?.token) {
      return loginResponse.body.data.token;
    }
    return null;
  }

  /**
   * Extract user role from a login or getMe response.
   * @param {object} response - The response from login() or getMe()
   * @returns {string|null}
   */
  static extractRole(response) {
    if (response.body.success && response.body.data?.user?.role) {
      return response.body.data.user.role;
    }
    if (response.body.success && response.body.data?.role) {
      return response.body.data.role;
    }
    return null;
  }
}

module.exports = { AuthPage };