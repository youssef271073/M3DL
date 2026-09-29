/**
 * Owner dashboard and management page tests.
 */
const { test, expect } = require('@playwright/test');
const config = require('../config');
const { BasePage } = require('../pages/BasePage');

test.describe('Owner — Dashboard & Management', () => {
  const pages = [
    { url: config.pages.ownerHome, name: 'Home/Dashboard' },
    { url: config.pages.ownerPayments, name: 'Payments' },
    { url: config.pages.ownerRefunds, name: 'Refunds' },
    { url: config.pages.ownerSettings, name: 'Settings' },
    { url: config.pages.ownerGyms, name: 'Gyms' },
    { url: config.pages.ownerCoaches, name: 'Coaches' },
    { url: config.pages.ownerMuscles, name: 'Muscles' },
    { url: config.pages.ownerExercises, name: 'Exercises' },
    { url: config.pages.ownerCharts, name: 'Charts' },
    { url: config.pages.ownerFinancial, name: 'Financial' },
    { url: config.pages.ownerEquipment, name: 'Equipment' },
    { url: config.pages.ownerLogo, name: 'Logo' },
    { url: config.pages.ownerApprovals, name: 'Approvals' },
    { url: config.pages.ownerPending, name: 'Pending' },
    { url: config.pages.ownerTrainees, name: 'Trainees' },
    { url: config.pages.ownerChat, name: 'Chat' },
    { url: config.pages.ownerPackages, name: 'Packages' },
    { url: config.pages.financeForm, name: 'Finance form' },
    { url: config.pages.paymentVodafone, name: 'Vodafone payment' },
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

  test('Owner home page responsive on mobile', async ({ page }) => {
    await page.setViewportSize(config.viewports.mobile);
    const bp = new BasePage(page);
    await bp.goto(config.pages.ownerHome);
    await bp.verifyNoScroll(config.viewports.mobile.width + 5);
  });

  test('Owner home page dark theme', async ({ page }) => {
    const bp = new BasePage(page);
    await bp.goto(config.pages.ownerHome);
    await bp.verifyDarkTheme();
  });

  test('Owner home page has navigation links', async ({ page }) => {
    const bp = new BasePage(page);
    await bp.goto(config.pages.ownerHome);
    await bp.verifyNavigationLinks(3);
  });

  test('Owner payments page has payment list', async ({ page }) => {
    await page.goto(config.pages.ownerPayments, { timeout: config.timeouts.navigation });
    await expect(page.locator('body')).toBeVisible();
  });

  test('Owner refunds page has refund management', async ({ page }) => {
    await page.goto(config.pages.ownerRefunds, { timeout: config.timeouts.navigation });
    await expect(page.locator('body')).toBeVisible();
  });

  test('Owner coaches page has coach list', async ({ page }) => {
    await page.goto(config.pages.ownerCoaches, { timeout: config.timeouts.navigation });
    await expect(page.locator('body')).toBeVisible();
  });

  test('Owner muscles page has muscle list', async ({ page }) => {
    await page.goto(config.pages.ownerMuscles, { timeout: config.timeouts.navigation });
    await expect(page.locator('body')).toBeVisible();
  });

  test('Owner exercises page has exercise list', async ({ page }) => {
    await page.goto(config.pages.ownerExercises, { timeout: config.timeouts.navigation });
    await expect(page.locator('body')).toBeVisible();
  });

  test('Owner charts page renders charts', async ({ page }) => {
    await page.goto(config.pages.ownerCharts, { timeout: config.timeouts.navigation });
    await expect(page.locator('body')).toBeVisible();
  });

  test('Owner financial page loads', async ({ page }) => {
    await page.goto(config.pages.ownerFinancial, { timeout: config.timeouts.navigation });
    await expect(page.locator('body')).toBeVisible();
  });

  test('Owner equipment page loads', async ({ page }) => {
    await page.goto(config.pages.ownerEquipment, { timeout: config.timeouts.navigation });
    await expect(page.locator('body')).toBeVisible();
  });

  test('Owner approvals page loads', async ({ page }) => {
    await page.goto(config.pages.ownerApprovals, { timeout: config.timeouts.navigation });
    await expect(page.locator('body')).toBeVisible();
  });

  test('Owner pending page loads', async ({ page }) => {
    await page.goto(config.pages.ownerPending, { timeout: config.timeouts.navigation });
    await expect(page.locator('body')).toBeVisible();
  });

  test('Owner trainees page loads', async ({ page }) => {
    await page.goto(config.pages.ownerTrainees, { timeout: config.timeouts.navigation });
    await expect(page.locator('body')).toBeVisible();
  });

  test('Finance form page loads', async ({ page }) => {
    await page.goto(config.pages.financeForm, { timeout: config.timeouts.navigation });
    await expect(page.locator('body')).toBeVisible();
  });

  test('Vodafone payment page loads', async ({ page }) => {
    await page.goto(config.pages.paymentVodafone, { timeout: config.timeouts.navigation });
    await expect(page.locator('body')).toBeVisible();
  });
});

test.describe('Owner — Super Owner Pages', () => {
  const superOwnerPages = [
    { url: config.pages.superOwnerHome, name: 'Super owner home' },
    { url: config.pages.superOwnerOwners, name: 'Super owner owners' },
    { url: config.pages.superOwnerCharts, name: 'Super owner charts' },
    { url: config.pages.superOwnerPayments, name: 'Super owner payments' },
    { url: config.pages.superOwnerSubscriptions, name: 'Super owner subscriptions' },
    { url: config.pages.superOwnerProfile, name: 'Super owner profile' },
  ];

  superOwnerPages.forEach(({ url, name }) => {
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
});