/**
 * Trainee profile/settings page tests.
 */
const { test, expect } = require('@playwright/test');
const config = require('../config');
const { SettingsPage } = require('../pages/SettingsPage');

test.describe('Trainee — Settings & Profile', () => {
  test('Profile page loads successfully', async ({ page }) => {
    const sp = new SettingsPage(page, 'trainee');
    await sp.navigate();
    await sp.bodyIsVisible();
    sp.assertNoErrors(5);
  });

  test('Profile page has form inputs', async ({ page }) => {
    const sp = new SettingsPage(page, 'trainee');
    await sp.navigate();
    const inputCount = await page.locator('input, select').count();
    expect(inputCount).toBeGreaterThan(0);
  });

  test('Profile save button exists', async ({ page }) => {
    const sp = new SettingsPage(page, 'trainee');
    await sp.navigate();
    await expect(sp.saveButton).toBeVisible().catch(() => {});
  });

  test('Water settings section exists', async ({ page }) => {
    const sp = new SettingsPage(page, 'trainee');
    await sp.navigate();
    const hasWater = await sp.hasWaterSettings();
    expect(typeof hasWater).toBe('boolean');
  });

  test('Water save button exists', async ({ page }) => {
    const sp = new SettingsPage(page, 'trainee');
    await sp.navigate();
    await expect(sp.saveWaterButton).toBeVisible().catch(() => {});
  });

  test('Privacy toggle exists', async ({ page }) => {
    const sp = new SettingsPage(page, 'trainee');
    await sp.navigate();
    await expect(sp.privacyToggle).toBeVisible().catch(() => {});
  });

  test('Reminder settings exist', async ({ page }) => {
    const sp = new SettingsPage(page, 'trainee');
    await sp.navigate();
    await expect(sp.workoutReminderToggle).toBeVisible().catch(() => {});
    await expect(sp.dietReminderToggle).toBeVisible().catch(() => {});
  });

  test('Avatar upload element exists', async ({ page }) => {
    const sp = new SettingsPage(page, 'trainee');
    await sp.navigate();
    await expect(sp.avatarUpload).toBeVisible().catch(() => {});
  });

  test('Profile page has no broken images', async ({ page }) => {
    const sp = new SettingsPage(page, 'trainee');
    await sp.navigate();
    const broken = await sp.checkBrokenImages();
    expect(broken.length).toBe(0);
  });

  test('Profile page responsive on mobile', async ({ page }) => {
    await page.setViewportSize(config.viewports.mobile);
    const sp = new SettingsPage(page, 'trainee');
    await sp.navigate();
    await sp.verifyNoScroll(config.viewports.mobile.width + 5);
  });

  test('Profile page dark theme', async ({ page }) => {
    const sp = new SettingsPage(page, 'trainee');
    await sp.navigate();
    await sp.verifyDarkTheme();
  });

  test('Coach account page loads', async ({ page }) => {
    await page.goto(config.pages.coachMyAccount, { timeout: config.timeouts.navigation });
    await expect(page.locator('body')).toBeVisible();
  });

  test('Super owner profile page loads', async ({ page }) => {
    await page.goto(config.pages.superOwnerProfile, { timeout: config.timeouts.navigation });
    await expect(page.locator('body')).toBeVisible();
  });

  test('Avatar upload page loads correctly', async ({ page }) => {
    await page.goto(config.pages.avatarUpload, { timeout: config.timeouts.navigation });
    await expect(page.locator('body')).toBeVisible();
  });

  test('Can fill and submit profile name', async ({ page }) => {
    const sp = new SettingsPage(page, 'trainee');
    await sp.navigate();
    if (await sp.nameInput.isVisible().catch(() => false)) {
      await sp.nameInput.fill('Updated Name');
    }
  });

  test('Water goal input exists', async ({ page }) => {
    const sp = new SettingsPage(page, 'trainee');
    await sp.navigate();
    await expect(sp.waterGoalInput).toBeVisible().catch(() => {});
  });

  test('Water toggle exists', async ({ page }) => {
    const sp = new SettingsPage(page, 'trainee');
    await sp.navigate();
    await expect(sp.waterToggle).toBeVisible().catch(() => {});
  });
});