/**
 * Authentication tests covering all auth flows.
 * Tests login, logout, registration, password reset, session, and permissions.
 */
const { test, expect } = require('@playwright/test');
const config = require('../config');
const { LoginPage } = require('../pages/LoginPage');
const { AuthPage } = require('../pages/AuthPage');
const { BasePage } = require('../pages/BasePage');

test.describe('Authentication — Login Pages', () => {
  const roles = ['trainee', 'coach', 'owner'];

  roles.forEach(role => {
    test(`${role} login page loads correctly`, async ({ page }) => {
      const loginPage = new LoginPage(page, role);
      await loginPage.navigate();
      await loginPage.bodyIsVisible();
      await expect(loginPage.form).toBeVisible();
      loginPage.assertNoErrors();
    });
  });

  roles.forEach(role => {
    test(`${role} login page has no broken images`, async ({ page }) => {
      const loginPage = new LoginPage(page, role);
      await loginPage.navigate();
      const broken = await loginPage.checkBrokenImages();
      expect(broken.length).toBe(0);
    });
  });

  test('Trainee login with valid credentials redirects away from login', async ({ page }) => {
    const loginPage = new LoginPage(page, 'trainee');
    await loginPage.navigate();
    await loginPage.login(config.accounts.trainee.email, config.accounts.trainee.password);
    const loggedIn = !page.url().includes('login') && !page.url().includes('index');
    expect(loggedIn).toBeTruthy();
  });

  test('Login with wrong password shows error', async ({ page }) => {
    const loginPage = new LoginPage(page, 'trainee');
    await loginPage.navigate();
    await loginPage.login(config.accounts.trainee.email, 'WrongPassword123!');
    const hasError = await loginPage.getErrorMessage();
    const stayedOnLogin = await loginPage.isLoginPage();
    expect(hasError !== null || stayedOnLogin).toBeTruthy();
  });

  test('Login with nonexistent email shows error', async ({ page }) => {
    const loginPage = new LoginPage(page, 'trainee');
    await loginPage.navigate();
    await loginPage.login('nonexistent@example.com', 'WrongPassword123!');
    const hasError = await loginPage.getErrorMessage();
    const stayedOnLogin = await loginPage.isLoginPage();
    expect(hasError !== null || stayedOnLogin).toBeTruthy();
  });

  test('Login with empty fields does not submit', async ({ page }) => {
    const loginPage = new LoginPage(page, 'trainee');
    await loginPage.navigate();
    await loginPage.login('', '');
    const stillOnLogin = await loginPage.isLoginPage();
    expect(stillOnLogin).toBeTruthy();
  });

  test('Login with missing password field shows validation', async ({ page }) => {
    const loginPage = new LoginPage(page, 'trainee');
    await loginPage.navigate();
    await loginPage.emailInput.fill(config.accounts.trainee.email);
    await loginPage.submitButton.click();
    await page.waitForTimeout(1000);
    const stillOnLogin = await loginPage.isLoginPage();
    expect(stillOnLogin).toBeTruthy();
  });

  test('Forgot password link navigates correctly', async ({ page }) => {
    const loginPage = new LoginPage(page, 'trainee');
    await loginPage.navigate();
    if (await loginPage.forgotPasswordLink.isVisible().catch(() => false)) {
      await loginPage.forgotPasswordLink.click();
      await page.waitForTimeout(1000);
      const url = page.url();
      expect(url.includes('forgot') || url.includes('reset')).toBeTruthy();
    }
  });

  test('Register link navigates correctly', async ({ page }) => {
    const loginPage = new LoginPage(page, 'trainee');
    await loginPage.navigate();
    if (await loginPage.registerLink.isVisible().catch(() => false)) {
      await loginPage.registerLink.click();
      await page.waitForTimeout(1000);
      const url = page.url();
      expect(url.includes('create-account')).toBeTruthy();
    }
  });
});

test.describe('Authentication — API Auth Flow', () => {
  test('API login returns token for valid credentials', async ({ request }) => {
    const authPage = new AuthPage(request);
    const result = await authPage.login(config.accounts.trainee.email, config.accounts.trainee.password);
    expect(result.status).toBe(200);
    expect(result.body.success).toBe(true);
    expect(result.body.data).toBeDefined();
    expect(result.body.data.token).toBeDefined();
  });

  test('API login fails for wrong password', async ({ request }) => {
    const authPage = new AuthPage(request);
    const result = await authPage.login(config.accounts.trainee.email, 'WrongPassword123!');
    expect(result.status).toBe(401);
    expect(result.body.success).toBe(false);
  });

  test('API login fails for nonexistent user', async ({ request }) => {
    const authPage = new AuthPage(request);
    const result = await authPage.login('nonexistent@example.com', 'WrongPassword123!');
    expect(result.status).toBe(401);
    expect(result.body.success).toBe(false);
  });

  test('API login validates missing fields', async ({ request }) => {
    const authPage = new AuthPage(request);
    const result1 = await authPage.login('', 'password');
    expect(result1.status).toBe(400);
    expect(result1.body.success).toBe(false);

    const result2 = await authPage.login('test@test.com', '');
    expect(result2.status).toBe(400);
    expect(result2.body.success).toBe(false);
  });

  test('GET /me returns user data with valid token', async ({ request }) => {
    const authPage = new AuthPage(request);
    const loginResult = await authPage.login(config.accounts.trainee.email, config.accounts.trainee.password);
    const token = AuthPage.extractToken(loginResult);
    expect(token).toBeTruthy();

    const meResult = await authPage.getMe(token);
    expect(meResult.status).toBe(200);
    expect(meResult.body.success).toBe(true);
  });

  test('GET /me returns 401 without token', async ({ request }) => {
    const authPage = new AuthPage(request);
    const result = await authPage.accessProtectedEndpoint(config.endpoints.me);
    expect(result.status).toBe(401);
    expect(result.body.success).toBe(false);
  });

  test('GET /me returns 401 with invalid token', async ({ request }) => {
    const authPage = new AuthPage(request);
    const result = await authPage.getMe('invalid-token');
    expect([401, 403]).toContain(result.status);
    expect(result.body.success).toBe(false);
  });

  test('Protected routes return 401 when unauthenticated', async ({ request }) => {
    const authPage = new AuthPage(request);
    const protectedEndpoints = [
      config.endpoints.traineeDashboard,
      config.endpoints.coachDashboard,
      config.endpoints.ownerDashboard,
      config.endpoints.traineePlan,
      config.endpoints.notifications,
    ];

    for (const endpoint of protectedEndpoints) {
      const result = await authPage.accessProtectedEndpoint(endpoint);
      expect([401, 403]).toContain(result.status);
    }
  });
});

test.describe('Authentication — Logout & Session', () => {
  test('Logout clears session state', async ({ page }) => {
    const loginPage = new LoginPage(page, 'trainee');
    await loginPage.navigate();
    await loginPage.login(config.accounts.trainee.email, config.accounts.trainee.password);
    await page.waitForTimeout(2000);

    // Try to find and click logout
    const logoutBtn = page.locator('button:has-text("خروج"), a:has-text("خروج"), [data-action="logout"]');
    if (await logoutBtn.isVisible().catch(() => false)) {
      await logoutBtn.click();
      await page.waitForTimeout(1000);
    }

    // Try to access protected page after logout
    await page.goto(config.pages.traineeHome, { timeout: config.timeouts.navigation });
    await page.waitForTimeout(2000);
    const url = page.url();
    expect(url.includes('login') || url.includes('index')).toBeTruthy();
  });

  test('Unauthenticated users redirected from protected pages', async ({ page }) => {
    const protectedPages = [
      config.pages.traineeHome,
      config.pages.traineeWorkout,
      config.pages.traineeDiet,
      config.pages.coachHome,
      config.pages.ownerHome,
    ];

    for (const url of protectedPages) {
      await page.goto(url, { timeout: config.timeouts.navigation });
      await page.waitForTimeout(2000);
      const currentUrl = page.url();
      expect(
        currentUrl.includes('login') ||
        currentUrl.includes('index') ||
        currentUrl === config.baseURL + '/'
      ).toBeTruthy();
    }
  });
});

test.describe('Authentication — Role Permissions', () => {
  test('Coach cannot access owner pages', async ({ page }) => {
    // Login as coach via API first to set token
    await page.goto(config.pages.loginCoach, { timeout: config.timeouts.navigation });
    await page.fill('input[type="email"], input[type="text"]', config.accounts.coach.email);
    await page.fill('input[type="password"]', config.accounts.coach.password);
    await page.click('button[type="submit"]').catch(() => {});
    await page.waitForTimeout(2000);

    // Try to access owner page
    await page.goto(config.pages.ownerHome, { timeout: config.timeouts.navigation });
    await page.waitForTimeout(2000);
    const url = page.url();
    expect(url.includes('login') || url.includes('owner-home') === false).toBeTruthy();
  });

  test('Trainee cannot access coach dashboard', async ({ page }) => {
    await page.goto(config.pages.loginTrainee, { timeout: config.timeouts.navigation });
    await page.fill('input[type="email"], input[type="text"]', config.accounts.trainee.email);
    await page.fill('input[type="password"]', config.accounts.trainee.password);
    await page.click('button[type="submit"]').catch(() => {});
    await page.waitForTimeout(2000);

    await page.goto(config.pages.coachHome, { timeout: config.timeouts.navigation });
    await page.waitForTimeout(2000);
    const url = page.url();
    expect(url.includes('login') || url.includes('coach-home') === false).toBeTruthy();
  });
});