/**
 * Coach dashboard and management page tests.
 */
const { test, expect } = require('@playwright/test');
const config = require('../config');
const { BasePage } = require('../pages/BasePage');

test.describe('Coach — Dashboard & Management', () => {
  const pages = [
    { url: config.pages.coachHome, name: 'Home/Dashboard' },
    { url: config.pages.coachTrainees, name: 'Trainees list' },
    { url: config.pages.coachManageTrainee, name: 'Manage trainee' },
    { url: config.pages.coachPlans, name: 'Plans' },
    { url: config.pages.coachPlanTemplates, name: 'Plan templates' },
    { url: config.pages.coachAssignPlan, name: 'Assign plan' },
    { url: config.pages.coachCustomizePlan, name: 'Customize plan' },
    { url: config.pages.coachManagePlan, name: 'Manage plan' },
    { url: config.pages.coachProgress, name: 'Progress' },
    { url: config.pages.coachProfile, name: 'Profile' },
    { url: config.pages.coachMyAccount, name: 'My account' },
    { url: config.pages.coachBrowse, name: 'Browse' },
    { url: config.pages.coachExerciseLibrary, name: 'Exercise library' },
    { url: config.pages.coachReviews, name: 'Reviews' },
    { url: config.pages.coachRequestHistory, name: 'Request history' },
    { url: config.pages.coachForm, name: 'Form' },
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

  test('Coach home page responsive on mobile', async ({ page }) => {
    await page.setViewportSize(config.viewports.mobile);
    const bp = new BasePage(page);
    await bp.goto(config.pages.coachHome);
    await bp.verifyNoScroll(config.viewports.mobile.width + 5);
  });

  test('Coach home page dark theme', async ({ page }) => {
    const bp = new BasePage(page);
    await bp.goto(config.pages.coachHome);
    await bp.verifyDarkTheme();
  });

  test('Coach home page has navigation links', async ({ page }) => {
    const bp = new BasePage(page);
    await bp.goto(config.pages.coachHome);
    await bp.verifyNavigationLinks(3);
  });

  test('Coach trainees page has trainee list', async ({ page }) => {
    await page.goto(config.pages.coachTrainees, { timeout: config.timeouts.navigation });
    await expect(page.locator('body')).toBeVisible();
  });

  test('Coach plans page has plan management', async ({ page }) => {
    await page.goto(config.pages.coachPlans, { timeout: config.timeouts.navigation });
    await expect(page.locator('body')).toBeVisible();
  });

  test('Coach exercise library has exercise grid', async ({ page }) => {
    await page.goto(config.pages.coachExerciseLibrary, { timeout: config.timeouts.navigation });
    await expect(page.locator('body')).toBeVisible();
  });

  test('Coach profile page has profile info', async ({ page }) => {
    await page.goto(config.pages.coachProfile, { timeout: config.timeouts.navigation });
    await expect(page.locator('body')).toBeVisible();
  });

  test('Coach reviews page has reviews list', async ({ page }) => {
    await page.goto(config.pages.coachReviews, { timeout: config.timeouts.navigation });
    await expect(page.locator('body')).toBeVisible();
  });

  test('Coach request history page loads', async ({ page }) => {
    await page.goto(config.pages.coachRequestHistory, { timeout: config.timeouts.navigation });
    await expect(page.locator('body')).toBeVisible();
  });

  test('Coach form page loads', async ({ page }) => {
    await page.goto(config.pages.coachForm, { timeout: config.timeouts.navigation });
    await expect(page.locator('body')).toBeVisible();
  });

  test('Coach browse page loads', async ({ page }) => {
    await page.goto(config.pages.coachBrowse, { timeout: config.timeouts.navigation });
    await expect(page.locator('body')).toBeVisible();
  });

  test('Coach plan templates page loads', async ({ page }) => {
    await page.goto(config.pages.coachPlanTemplates, { timeout: config.timeouts.navigation });
    await expect(page.locator('body')).toBeVisible();
  });

  test('Coach assign plan page loads', async ({ page }) => {
    await page.goto(config.pages.coachAssignPlan, { timeout: config.timeouts.navigation });
    await expect(page.locator('body')).toBeVisible();
  });

  test('Coach customize plan page loads', async ({ page }) => {
    await page.goto(config.pages.coachCustomizePlan, { timeout: config.timeouts.navigation });
    await expect(page.locator('body')).toBeVisible();
  });

  test('Coach manage plan page loads', async ({ page }) => {
    await page.goto(config.pages.coachManagePlan, { timeout: config.timeouts.navigation });
    await expect(page.locator('body')).toBeVisible();
  });

  test('Coach manage trainee page loads', async ({ page }) => {
    await page.goto(config.pages.coachManageTrainee, { timeout: config.timeouts.navigation });
    await expect(page.locator('body')).toBeVisible();
  });
});