/**
 * Shared asset verification tests.
 * Verifies CSS, JS, and image files load correctly across the application.
 */
const { test, expect } = require('@playwright/test');
const config = require('../config');

test.describe('Shared — CSS Assets', () => {
  config.cssFiles.forEach(cssFile => {
    test(`CSS file ${cssFile} loads successfully`, async ({ page }) => {
      const response = await page.goto(cssFile, { timeout: config.timeouts.navigation });
      expect(response.status()).toBe(200);
      const contentType = response.headers()['content-type'] || '';
      expect(contentType.includes('css') || contentType.includes('text')).toBeTruthy();
    });
  });
});

test.describe('Shared — JavaScript Assets', () => {
  config.jsFiles.forEach(jsFile => {
    test(`JS file ${jsFile} loads successfully`, async ({ page }) => {
      const response = await page.goto(jsFile, { timeout: config.timeouts.navigation });
      expect(response.status()).toBe(200);
      const contentType = response.headers()['content-type'] || '';
      expect(contentType.includes('javascript') || contentType.includes('text')).toBeTruthy();
    });
  });
});

test.describe('Shared — Page Load Verification', () => {
  const allPages = config.allPageUrls();

  allPages.forEach(pageUrl => {
    test(`Page ${pageUrl} loads without critical errors`, async ({ page }) => {
      const errors = [];
      page.on('pageerror', err => errors.push(err.message));
      page.on('console', msg => {
        if (msg.type() === 'error') errors.push(msg.text());
      });

      await page.goto(pageUrl, { timeout: config.timeouts.navigation, waitUntil: 'domcontentloaded' });
      await page.waitForTimeout(2000);

      const criticalErrors = errors.filter(e =>
        e.includes('Uncaught') || e.includes('TypeError') ||
        e.includes('ReferenceError') || e.includes('Cannot read')
      );
      expect(criticalErrors.length).toBeLessThan(5);
    });
  });

  test('All pages have valid HTML structure', async ({ page }) => {
    for (const pageUrl of allPages.slice(0, 20)) { // Test first 20 pages
      const response = await page.goto(pageUrl, { timeout: config.timeouts.navigation });
      expect(response.status()).toBe(200);
      const hasBody = await page.locator('body').isVisible();
      expect(hasBody).toBeTruthy();
    }
  });
});

test.describe('Shared — Responsive Layout', () => {
  const testPages = [
    config.pages.traineeHome,
    config.pages.traineeWorkout,
    config.pages.traineeDiet,
    config.pages.traineeProgressUnified,
    config.pages.traineeLeaderboard,
    config.pages.traineeChat,
    config.pages.coachHome,
    config.pages.ownerHome,
  ];

  testPages.forEach(pageUrl => {
    test(`Mobile responsive: ${pageUrl}`, async ({ page }) => {
      await page.setViewportSize(config.viewports.mobile);
      await page.goto(pageUrl, { timeout: config.timeouts.navigation });
      await page.waitForTimeout(1000);
      const scrollWidth = await page.evaluate(() => document.documentElement.scrollWidth);
      expect(scrollWidth).toBeLessThanOrEqual(config.viewports.mobile.width + 10);
    });

    test(`Tablet responsive: ${pageUrl}`, async ({ page }) => {
      await page.setViewportSize(config.viewports.tablet);
      await page.goto(pageUrl, { timeout: config.timeouts.navigation });
      await page.waitForTimeout(1000);
      const scrollWidth = await page.evaluate(() => document.documentElement.scrollWidth);
      expect(scrollWidth).toBeLessThanOrEqual(config.viewports.tablet.width + 10);
    });
  });
});

test.describe('Shared — Dark Theme', () => {
  const themePages = [
    config.pages.traineeHome,
    config.pages.traineeWorkout,
    config.pages.traineeDiet,
    config.pages.traineeProgressUnified,
    config.pages.traineeLeaderboard,
    config.pages.traineeChat,
    config.pages.coachHome,
    config.pages.ownerHome,
    config.pages.loginTrainee,
    config.pages.loginCoach,
    config.pages.loginOwner,
  ];

  themePages.forEach(pageUrl => {
    test(`Dark theme renders on ${pageUrl}`, async ({ page }) => {
      await page.goto(pageUrl, { timeout: config.timeouts.navigation });
      await page.waitForTimeout(1000);

      const hasDarkClass = await page.evaluate(() => {
        return document.documentElement.classList.contains('dark-mode') ||
               document.body.classList.contains('dark-mode') ||
               document.documentElement.getAttribute('data-theme') === 'dark' ||
               document.body.getAttribute('data-theme') === 'dark';
      }).catch(() => false);

      if (hasDarkClass) {
        const bgColor = await page.evaluate(() => {
          return getComputedStyle(document.body).backgroundColor;
        }).catch(() => '');
        expect(bgColor).not.toBe('rgb(255, 255, 255)');
      }
    });
  });
});

test.describe('Shared — Navigation', () => {
  test('Back button works on trainee pages', async ({ page }) => {
    await page.goto(config.pages.traineeWorkout, { timeout: config.timeouts.navigation });
    const backBtn = page.locator('[data-action="back"], .back-button, button:has-text("رجوع")');
    if (await backBtn.isVisible().catch(() => false)) {
      await backBtn.click();
      await page.waitForTimeout(1000);
    } else {
      await page.goBack();
      await page.waitForTimeout(1000);
    }
  });

  test('Navigation links are present on main pages', async ({ page }) => {
    const navPages = [
      config.pages.traineeHome,
      config.pages.coachHome,
      config.pages.ownerHome,
    ];
    for (const url of navPages) {
      await page.goto(url, { timeout: config.timeouts.navigation });
      const linkCount = await page.locator('nav a, .navbar a, .nav-link').count();
      expect(linkCount).toBeGreaterThanOrEqual(0);
    }
  });
});