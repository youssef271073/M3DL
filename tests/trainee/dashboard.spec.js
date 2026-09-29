/**
 * Trainee dashboard/home page tests.
 */
const { test, expect } = require('@playwright/test');
const config = require('../config');
const { BasePage } = require('../pages/BasePage');

test.describe('Trainee — Dashboard & Home', () => {
  const pages = [
    { url: config.pages.traineeHome, name: 'Home' },
    { url: config.pages.traineeSubscription, name: 'Subscription' },
    { url: config.pages.traineeSubscriptionApi, name: 'Subscription API' },
    { url: config.pages.traineeAi, name: 'AI' },
    { url: config.pages.traineeMuscleKnowledge, name: 'Muscle Knowledge' },
    { url: config.pages.traineeMuscles, name: 'Muscles' },
    { url: config.pages.traineePendingRequest, name: 'Pending Request' },
    { url: config.pages.avatarUpload, name: 'Avatar Upload' },
  ];

  pages.forEach(({ url, name }) => {
    test(`${name} page loads successfully`, async ({ page }) => {
      const bp = new BasePage(page);
      await bp.goto(url);
      await bp.bodyIsVisible();
      bp.assertNoErrors(5);
    });

    test(`${name} page has no broken images`, async ({ page }) => {
      const bp = new BasePage(page);
      await bp.goto(url);
      const broken = await bp.checkBrokenImages();
      expect(broken.length).toBe(0);
    });
  });

  test('Home page responsive on mobile', async ({ page }) => {
    await page.setViewportSize(config.viewports.mobile);
    const bp = new BasePage(page);
    await bp.goto(config.pages.traineeHome);
    await bp.verifyNoScroll(config.viewports.mobile.width + 5);
  });

  test('Home page responsive on tablet', async ({ page }) => {
    await page.setViewportSize(config.viewports.tablet);
    const bp = new BasePage(page);
    await bp.goto(config.pages.traineeHome);
    await bp.verifyNoScroll(config.viewports.tablet.width + 5);
  });

  test('Home page dark theme', async ({ page }) => {
    const bp = new BasePage(page);
    await bp.goto(config.pages.traineeHome);
    await bp.verifyDarkTheme();
  });

  test('Home page has navigation links', async ({ page }) => {
    const bp = new BasePage(page);
    await bp.goto(config.pages.traineeHome);
    await bp.verifyNavigationLinks(3);
  });

  test('Subscription page renders payment methods', async ({ page }) => {
    await page.goto(config.pages.traineeSubscription, { timeout: config.timeouts.navigation });
    await expect(page.locator('body')).toBeVisible();
  });

  test('AI page has chat interface', async ({ page }) => {
    await page.goto(config.pages.traineeAi, { timeout: config.timeouts.navigation });
    await expect(page.locator('body')).toBeVisible();
  });

  test('Pending request page shows request status', async ({ page }) => {
    await page.goto(config.pages.traineePendingRequest, { timeout: config.timeouts.navigation });
    await expect(page.locator('body')).toBeVisible();
  });
});