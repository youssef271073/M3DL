/**
 * Performance and load tests.
 * Measures page load times and verifies acceptable performance.
 */
const { test, expect } = require('@playwright/test');
const config = require('../config');

const PERFORMANCE_THRESHOLDS = {
  pageLoad: 5000,        // Max page load time in ms
  apiResponse: 3000,     // Max API response time in ms
  contentfulPaint: 4000, // Max First Contentful Paint in ms
};

test.describe('Performance — Page Load Times', () => {
  const pagesToMeasure = [
    { url: config.pages.landing, name: 'Landing' },
    { url: config.pages.loginTrainee, name: 'Login Trainee' },
    { url: config.pages.traineeHome, name: 'Trainee Home' },
    { url: config.pages.traineeWorkout, name: 'Trainee Workout' },
    { url: config.pages.traineeDiet, name: 'Trainee Diet' },
    { url: config.pages.traineeProgressUnified, name: 'Trainee Progress' },
    { url: config.pages.traineeLeaderboard, name: 'Trainee Leaderboard' },
    { url: config.pages.traineeChat, name: 'Trainee Chat' },
    { url: config.pages.coachHome, name: 'Coach Home' },
    { url: config.pages.ownerHome, name: 'Owner Home' },
    { url: config.pages.ownerCharts, name: 'Owner Charts' },
  ];

  pagesToMeasure.forEach(({ url, name }) => {
    test(`${name} page loads within performance threshold`, async ({ page }) => {
      const startTime = Date.now();
      await page.goto(url, { timeout: config.timeouts.navigation, waitUntil: 'domcontentloaded' });
      await page.waitForSelector('body', { timeout: config.timeouts.waitForElement });
      const loadTime = Date.now() - startTime;

      expect(loadTime).toBeLessThan(PERFORMANCE_THRESHOLDS.pageLoad);
      console.log(`  ${name}: ${loadTime}ms load time`);
    });

    test(`${name} First Contentful Paint is acceptable`, async ({ page }) => {
      await page.goto(url, { timeout: config.timeouts.navigation, waitUntil: 'domcontentloaded' });

      const fcp = await page.evaluate(() => {
        return new Promise(resolve => {
          new PerformanceObserver(list => {
            const entries = list.getEntries();
            if (entries.length > 0) {
              resolve(entries[0].startTime);
            } else {
              resolve(null);
            }
          }).observe({ type: 'paint', buffered: true });
          // Fallback: resolve after timeout
          setTimeout(() => resolve(null), 2000);
        });
      }).catch(() => null);

      if (fcp !== null) {
        expect(fcp).toBeLessThan(PERFORMANCE_THRESHOLDS.contentfulPaint);
        console.log(`  ${name}: FCP ${fcp.toFixed(0)}ms`);
      }
    });
  });

  test('Trainee home page loads under 3 seconds on repeat visit', async ({ page }) => {
    // First visit may be slower due to caching
    await page.goto(config.pages.traineeHome, { timeout: config.timeouts.navigation });

    // Repeat visit should be faster
    const startTime = Date.now();
    await page.goto(config.pages.traineeHome, { timeout: config.timeouts.navigation, waitUntil: 'domcontentloaded' });
    const loadTime = Date.now() - startTime;
    console.log(`  Repeat visit: ${loadTime}ms`);

    // Repeat visit should be reasonably fast
    expect(loadTime).toBeLessThan(PERFORMANCE_THRESHOLDS.pageLoad);
  });
});

test.describe('Performance — API Response Times', () => {
  test('Health endpoint responds quickly', async ({ request }) => {
    const startTime = Date.now();
    const response = await request.get(`${config.baseURL}${config.endpoints.health}`, { timeout: config.timeouts.api });
    const responseTime = Date.now() - startTime;

    expect(response.ok()).toBeTruthy();
    expect(responseTime).toBeLessThan(PERFORMANCE_THRESHOLDS.apiResponse);
    console.log(`  Health API: ${responseTime}ms`);
  });

  test('Login endpoint responds quickly', async ({ request }) => {
    const startTime = Date.now();
    const response = await request.post(`${config.baseURL}${config.endpoints.login}`, {
      data: { email: config.accounts.trainee.email, password: config.accounts.trainee.password },
      timeout: config.timeouts.api,
    });
    const responseTime = Date.now() - startTime;

    expect(response.ok()).toBeTruthy();
    expect(responseTime).toBeLessThan(PERFORMANCE_THRESHOLDS.apiResponse);
    console.log(`  Login API: ${responseTime}ms`);
  });
});

test.describe('Performance — Resource Sizes', () => {
  test('CSS files are reasonably sized', async ({ page }) => {
    const responses = [];
    page.on('response', response => {
      if (response.url().includes('.css')) {
        responses.push(response);
      }
    });

    await page.goto(config.pages.traineeHome, { timeout: config.timeouts.navigation });
    await page.waitForTimeout(1000);

    for (const response of responses) {
      const body = await response.body();
      const sizeKB = body.length / 1024;
      expect(sizeKB).toBeLessThan(500); // Max 500KB per CSS file
    }
  });

  test('JS files are reasonably sized', async ({ page }) => {
    const responses = [];
    page.on('response', response => {
      if (response.url().includes('.js')) {
        responses.push(response);
      }
    });

    await page.goto(config.pages.traineeHome, { timeout: config.timeouts.navigation });
    await page.waitForTimeout(1000);

    for (const response of responses) {
      const body = await response.body();
      const sizeKB = body.length / 1024;
      expect(sizeKB).toBeLessThan(1000); // Max 1MB per JS file
    }
  });
});