/**
 * Complete end-to-end user flow tests.
 * Tests full journeys for Guest, Trainee, Coach, and Owner roles.
 */
const { test, expect } = require('@playwright/test');
const config = require('../config');
const { AuthPage } = require('../pages/AuthPage');

/**
 * Helper: authenticate via API and store token in localStorage.
 */
async function loginViaAPI(page, request, role) {
  const account = config.accounts[role];
  const authPage = new AuthPage(request);
  const result = await authPage.login(account.email, account.password);
  
  if (result.body.success && result.body.data?.token) {
    const token = result.body.data.token;
    const user = result.body.data.user;
    
    // Store in localStorage for the frontend to use
    await page.evaluate(({ token, user }) => {
      localStorage.setItem('token', token);
      localStorage.setItem('user', JSON.stringify(user));
      localStorage.setItem('m3dl_auth', JSON.stringify({ token, user }));
      // Set document cookie for middleware
      document.cookie = `token=${token}; path=/; max-age=86400`;
    }, { token, user });
    
    return { token, user };
  }
  return null;
}

test.describe('User Flows — Guest', () => {
  test('Guest can view landing page', async ({ page }) => {
    await page.goto(config.frontendURL + config.pages.landing);
    await expect(page.locator('body')).toBeVisible();
  });

  test('Guest can access login pages', async ({ page }) => {
    await page.goto(config.frontendURL + config.pages.loginTrainee);
    await expect(page.locator('body')).toBeVisible();
    await expect(page.locator('form')).toBeVisible();
  });

  test('Guest can access registration page', async ({ page }) => {
    await page.goto(config.frontendURL + config.pages.registerTrainee);
    await expect(page.locator('body')).toBeVisible();
    await expect(page.locator('form')).toBeVisible();
  });

  test('Guest can access forgot password page', async ({ page }) => {
    await page.goto(config.frontendURL + config.pages.forgotPassword);
    await expect(page.locator('body')).toBeVisible();
  });

  test('Guest is redirected from protected pages', async ({ page }) => {
    await page.goto(config.frontendURL + config.pages.traineeHome);
    await page.waitForTimeout(2000);
    const url = page.url();
    expect(url.includes('login') || url.includes('index')).toBeTruthy();
  });
});

test.describe('User Flows — Trainee', () => {
  test('Trainee can login and view dashboard', async ({ page, request }) => {
    const auth = await loginViaAPI(page, request, 'trainee');
    expect(auth).not.toBeNull();
    
    await page.goto(config.frontendURL + config.pages.traineeHome);
    await expect(page.locator('body')).toBeVisible();
  });

  test('Trainee can view workout page', async ({ page, request }) => {
    await loginViaAPI(page, request, 'trainee');
    await page.goto(config.frontendURL + config.pages.traineeWorkout);
    await expect(page.locator('body')).toBeVisible();
  });

  test('Trainee can view diet page', async ({ page, request }) => {
    await loginViaAPI(page, request, 'trainee');
    await page.goto(config.frontendURL + config.pages.traineeDiet);
    await expect(page.locator('body')).toBeVisible();
  });

  test('Trainee can view progress page', async ({ page, request }) => {
    await loginViaAPI(page, request, 'trainee');
    await page.goto(config.frontendURL + config.pages.traineeProgressUnified);
    await expect(page.locator('body')).toBeVisible();
  });

  test('Trainee can view leaderboard', async ({ page, request }) => {
    await loginViaAPI(page, request, 'trainee');
    await page.goto(config.frontendURL + config.pages.traineeLeaderboard);
    await expect(page.locator('body')).toBeVisible();
  });

  test('Trainee can view chat', async ({ page, request }) => {
    await loginViaAPI(page, request, 'trainee');
    await page.goto(config.frontendURL + config.pages.traineeChat);
    await expect(page.locator('body')).toBeVisible();
  });

  test('Trainee can view notifications', async ({ page, request }) => {
    await loginViaAPI(page, request, 'trainee');
    await page.goto(config.frontendURL + config.pages.traineeNotifications);
    await expect(page.locator('body')).toBeVisible();
  });

  test('Trainee can view profile', async ({ page, request }) => {
    await loginViaAPI(page, request, 'trainee');
    await page.goto(config.frontendURL + config.pages.traineeProfile);
    await expect(page.locator('body')).toBeVisible();
  });

  test('Trainee can view subscription', async ({ page, request }) => {
    await loginViaAPI(page, request, 'trainee');
    await page.goto(config.frontendURL + config.pages.traineeSubscription);
    await expect(page.locator('body')).toBeVisible();
  });

  test('Trainee can view AI page', async ({ page, request }) => {
    await loginViaAPI(page, request, 'trainee');
    await page.goto(config.frontendURL + config.pages.traineeAi);
    await expect(page.locator('body')).toBeVisible();
  });

  test('Trainee can view muscles page', async ({ page, request }) => {
    await loginViaAPI(page, request, 'trainee');
    await page.goto(config.frontendURL + config.pages.traineeMuscles);
    await expect(page.locator('body')).toBeVisible();
  });

  test('Complete trainee journey — login, view pages, logout', async ({ page, request }) => {
    // Login via API
    const auth = await loginViaAPI(page, request, 'trainee');
    expect(auth).not.toBeNull();

    // Navigate through multiple pages
    const pages = [
      config.pages.traineeHome,
      config.pages.traineeWorkout,
      config.pages.traineeDiet,
      config.pages.traineeProgressUnified,
      config.pages.traineeLeaderboard,
      config.pages.traineeChat,
      config.pages.traineeProfile,
    ];

    for (const pageUrl of pages) {
      await page.goto(config.frontendURL + pageUrl);
      await expect(page.locator('body')).toBeVisible();
    }

    // Logout (clear session)
    await page.evaluate(() => {
      localStorage.clear();
      document.cookie.split(';').forEach(c => {
        document.cookie = c.replace(/^ +/, '').replace(/=.*/, '=;expires=' + new Date().toUTCString() + ';path=/');
      });
    });

    // Verify redirect to login
    await page.goto(config.frontendURL + config.pages.traineeHome);
    await page.waitForTimeout(1500);
    const url = page.url();
    expect(url.includes('login') || url.includes('index')).toBeTruthy();
  });
});

test.describe('User Flows — Coach', () => {
  test('Coach can login and view dashboard', async ({ page, request }) => {
    const auth = await loginViaAPI(page, request, 'coach');
    expect(auth).not.toBeNull();
    
    await page.goto(config.frontendURL + config.pages.coachHome);
    await expect(page.locator('body')).toBeVisible();
  });

  test('Coach can view trainees', async ({ page, request }) => {
    await loginViaAPI(page, request, 'coach');
    await page.goto(config.frontendURL + config.pages.coachTrainees);
    await expect(page.locator('body')).toBeVisible();
  });

  test('Coach can view plans', async ({ page, request }) => {
    await loginViaAPI(page, request, 'coach');
    await page.goto(config.frontendURL + config.pages.coachPlans);
    await expect(page.locator('body')).toBeVisible();
  });

  test('Coach can view messages', async ({ page, request }) => {
    await loginViaAPI(page, request, 'coach');
    await page.goto(config.frontendURL + config.pages.coachChat);
    await expect(page.locator('body')).toBeVisible();
  });

  test('Coach can view progress', async ({ page, request }) => {
    await loginViaAPI(page, request, 'coach');
    await page.goto(config.frontendURL + config.pages.coachProgress);
    await expect(page.locator('body')).toBeVisible();
  });

  test('Coach can view profile', async ({ page, request }) => {
    await loginViaAPI(page, request, 'coach');
    await page.goto(config.frontendURL + config.pages.coachProfile);
    await expect(page.locator('body')).toBeVisible();
  });

  test('Coach can view exercise library', async ({ page, request }) => {
    await loginViaAPI(page, request, 'coach');
    await page.goto(config.frontendURL + config.pages.coachExerciseLibrary);
    await expect(page.locator('body')).toBeVisible();
  });

  test('Complete coach journey', async ({ page, request }) => {
    await loginViaAPI(page, request, 'coach');
    
    const pages = [
      config.pages.coachHome,
      config.pages.coachTrainees,
      config.pages.coachPlans,
      config.pages.coachChat,
      config.pages.coachProgress,
      config.pages.coachExerciseLibrary,
    ];

    for (const pageUrl of pages) {
      await page.goto(config.frontendURL + pageUrl);
      await expect(page.locator('body')).toBeVisible();
    }

    // Logout
    await page.evaluate(() => {
      localStorage.clear();
    });
  });
});

test.describe('User Flows — Owner', () => {
  test('Owner can login and view dashboard', async ({ page, request }) => {
    const auth = await loginViaAPI(page, request, 'owner');
    expect(auth).not.toBeNull();
    
    await page.goto(config.frontendURL + config.pages.ownerHome);
    await expect(page.locator('body')).toBeVisible();
  });

  test('Owner can view payments', async ({ page, request }) => {
    await loginViaAPI(page, request, 'owner');
    await page.goto(config.frontendURL + config.pages.ownerPayments);
    await expect(page.locator('body')).toBeVisible();
  });

  test('Owner can view refunds', async ({ page, request }) => {
    await loginViaAPI(page, request, 'owner');
    await page.goto(config.frontendURL + config.pages.ownerRefunds);
    await expect(page.locator('body')).toBeVisible();
  });

  test('Owner can view coaches', async ({ page, request }) => {
    await loginViaAPI(page, request, 'owner');
    await page.goto(config.frontendURL + config.pages.ownerCoaches);
    await expect(page.locator('body')).toBeVisible();
  });

  test('Owner can view charts', async ({ page, request }) => {
    await loginViaAPI(page, request, 'owner');
    await page.goto(config.frontendURL + config.pages.ownerCharts);
    await expect(page.locator('body')).toBeVisible();
  });

  test('Owner can view financial page', async ({ page, request }) => {
    await loginViaAPI(page, request, 'owner');
    await page.goto(config.frontendURL + config.pages.ownerFinancial);
    await expect(page.locator('body')).toBeVisible();
  });

  test('Owner can view chat', async ({ page, request }) => {
    await loginViaAPI(page, request, 'owner');
    await page.goto(config.frontendURL + config.pages.ownerChat);
    await expect(page.locator('body')).toBeVisible();
  });

  test('Complete owner journey', async ({ page, request }) => {
    await loginViaAPI(page, request, 'owner');
    
    const pages = [
      config.pages.ownerHome,
      config.pages.ownerPayments,
      config.pages.ownerRefunds,
      config.pages.ownerCoaches,
      config.pages.ownerCharts,
      config.pages.ownerFinancial,
      config.pages.ownerSettings,
    ];

    for (const pageUrl of pages) {
      await page.goto(config.frontendURL + pageUrl);
      await expect(page.locator('body')).toBeVisible();
    }

    // Logout
    await page.evaluate(() => {
      localStorage.clear();
    });
  });
});

test.describe('User Flows — API Authentication', () => {
  test('API health check', async ({ request }) => {
    const response = await request.get(`${config.baseURL}${config.endpoints.health}`);
    expect(response.status()).toBe(200);
  });

  test('API login with valid credentials', async ({ request }) => {
    const authPage = new AuthPage(request);
    const result = await authPage.login(config.accounts.trainee.email, config.accounts.trainee.password);
    expect(result.status).toBe(200);
    expect(result.body.data.token).toBeDefined();
  });

  test('API login with invalid credentials', async ({ request }) => {
    const authPage = new AuthPage(request);
    const result = await authPage.login('wrong@email.com', 'wrongpass');
    expect(result.status).toBe(401);
  });

  test('API me endpoint with valid token', async ({ request }) => {
    const authPage = new AuthPage(request);
    const loginResult = await authPage.login(config.accounts.trainee.email, config.accounts.trainee.password);
    const token = AuthPage.extractToken(loginResult);
    
    const meResult = await authPage.getMe(token);
    expect(meResult.status).toBe(200);
    expect(meResult.body.data.user.email).toBe(config.accounts.trainee.email);
  });

  test('API me endpoint without token returns 401', async ({ request }) => {
    const authPage = new AuthPage(request);
    const result = await authPage.accessProtectedEndpoint(config.endpoints.me);
    expect(result.status).toBe(401);
  });

  test('API register validates input', async ({ request }) => {
    const response = await request.post(`${config.baseURL}${config.endpoints.register}`, {
      data: { email: '', password: '' }
    });
    expect([400, 422]).toContain(response.status());
  });
});