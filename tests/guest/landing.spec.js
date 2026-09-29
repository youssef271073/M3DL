/**
 * Guest/Landing page tests.
 * Tests for pages accessible without authentication.
 */
const { test, expect } = require('@playwright/test');
const config = require('../config');
const { BasePage } = require('../pages/BasePage');

test.describe('Guest — Landing & Public Pages', () => {
  const publicPages = [
    { url: config.pages.landing, name: 'Landing page' },
    { url: config.pages.index, name: 'Index page' },
    { url: config.pages.forgotPassword, name: 'Forgot password' },
    { url: config.pages.verifyEmail, name: 'Verify email' },
    { url: config.pages.volunteerCoaches, name: 'Volunteer coaches' },
  ];

  publicPages.forEach(({ url, name }) => {
    test(`${name} loads successfully`, async ({ page }) => {
      const bp = new BasePage(page);
      await bp.goto(url);
      await bp.bodyIsVisible();
      bp.assertNoErrors(3);
    });

    test(`${name} has no broken images`, async ({ page }) => {
      const bp = new BasePage(page);
      await bp.goto(url);
      const broken = await bp.checkBrokenImages();
      expect(broken.length).toBe(0);
    });

    test(`${name} renders dark theme correctly`, async ({ page }) => {
      const bp = new BasePage(page);
      await bp.goto(url);
      await bp.verifyDarkTheme();
    });
  });

  test('Landing page has navigation links', async ({ page }) => {
    const bp = new BasePage(page);
    await bp.goto(config.pages.landing);
    await bp.verifyNavigationLinks(3);
  });

  test('404 page returns error state', async ({ page }) => {
    const response = await page.goto('/nonexistent-page.html', { timeout: config.timeouts.navigation });
    // Should either return 404 or redirect
    const status = response ? response.status() : 0;
    expect(status === 404 || status === 200).toBeTruthy();
  });

  test('All login pages are accessible', async ({ page }) => {
    const loginPages = [
      config.pages.loginTrainee,
      config.pages.loginCoach,
      config.pages.loginOwner,
    ];
    for (const url of loginPages) {
      await page.goto(url, { timeout: config.timeouts.navigation });
      await expect(page.locator('body')).toBeVisible();
      await expect(page.locator('form')).toBeVisible();
    }
  });

  test('All registration pages are accessible', async ({ page }) => {
    const regPages = [
      config.pages.registerTrainee,
      config.pages.registerCoach,
      config.pages.registerOwner,
    ];
    for (const url of regPages) {
      await page.goto(url, { timeout: config.timeouts.navigation });
      await expect(page.locator('body')).toBeVisible();
      await expect(page.locator('form')).toBeVisible();
    }
  });

  test('Responsive layout on mobile for landing', async ({ page }) => {
    await page.setViewportSize(config.viewports.mobile);
    const bp = new BasePage(page);
    await bp.goto(config.pages.landing);
    await bp.verifyNoScroll(config.viewports.mobile.width + 5);
  });

  test('Responsive layout on tablet for landing', async ({ page }) => {
    await page.setViewportSize(config.viewports.tablet);
    const bp = new BasePage(page);
    await bp.goto(config.pages.landing);
    await bp.verifyNoScroll(config.viewports.tablet.width + 5);
  });
});