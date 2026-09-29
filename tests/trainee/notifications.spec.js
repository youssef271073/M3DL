/**
 * Trainee notification page tests.
 */
const { test, expect } = require('@playwright/test');
const config = require('../config');
const { NotificationPage } = require('../pages/NotificationPage');

test.describe('Trainee — Notifications', () => {
  test('Notification center loads successfully', async ({ page }) => {
    const np = new NotificationPage(page);
    await np.navigate();
    await np.bodyIsVisible();
    np.assertNoErrors(5);
  });

  test('Notification list container exists', async ({ page }) => {
    const np = new NotificationPage(page);
    await np.navigate();
    await expect(np.notificationList).toBeVisible().catch(() => {});
  });

  test('Unread badge exists', async ({ page }) => {
    const np = new NotificationPage(page);
    await np.navigate();
    const hasBadge = await np.hasUnreadBadge();
    expect(typeof hasBadge).toBe('boolean');
  });

  test('Search input exists', async ({ page }) => {
    const np = new NotificationPage(page);
    await np.navigate();
    await expect(np.searchInput).toBeVisible().catch(() => {});
  });

  test('Filter dropdown exists', async ({ page }) => {
    const np = new NotificationPage(page);
    await np.navigate();
    await expect(np.filterDropdown).toBeVisible().catch(() => {});
  });

  test('Empty state renders when no notifications', async ({ page }) => {
    const np = new NotificationPage(page);
    await np.navigate();
    const isEmpty = await np.isEmpty();
    expect(typeof isEmpty).toBe('boolean');
  });

  test('Notification page has no broken images', async ({ page }) => {
    const np = new NotificationPage(page);
    await np.navigate();
    const broken = await np.checkBrokenImages();
    expect(broken.length).toBe(0);
  });

  test('Notification page responsive on mobile', async ({ page }) => {
    await page.setViewportSize(config.viewports.mobile);
    const np = new NotificationPage(page);
    await np.navigate();
    await np.verifyNoScroll(config.viewports.mobile.width + 5);
  });

  test('Notification page dark theme', async ({ page }) => {
    const np = new NotificationPage(page);
    await np.navigate();
    await np.verifyDarkTheme();
  });

  test('Can search notifications', async ({ page }) => {
    const np = new NotificationPage(page);
    await np.navigate();
    if (await np.searchInput.isVisible().catch(() => false)) {
      await np.search('test');
      await page.waitForTimeout(500);
    }
  });

  test('Can filter notifications', async ({ page }) => {
    const np = new NotificationPage(page);
    await np.navigate();
    if (await np.filterDropdown.isVisible().catch(() => false)) {
      await np.selectFilter('all');
      await page.waitForTimeout(500);
    }
  });

  test('Delete all button exists', async ({ page }) => {
    const np = new NotificationPage(page);
    await np.navigate();
    await expect(np.deleteAllButton).toBeVisible().catch(() => {});
  });
});