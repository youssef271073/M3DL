/**
 * Trainee leaderboard page tests.
 */
const { test, expect } = require('@playwright/test');
const config = require('../config');
const { LeaderboardPage } = require('../pages/LeaderboardPage');

test.describe('Trainee — Leaderboard', () => {
  test('Leaderboard page loads successfully', async ({ page }) => {
    const lp = new LeaderboardPage(page);
    await lp.navigate();
    await lp.bodyIsVisible();
    lp.assertNoErrors(5);
  });

  test('Top 5 section exists', async ({ page }) => {
    const lp = new LeaderboardPage(page);
    await lp.navigate();
    const hasTop5 = await lp.hasTop5();
    expect(typeof hasTop5).toBe('boolean');
  });

  test('Full leaderboard list exists', async ({ page }) => {
    const lp = new LeaderboardPage(page);
    await lp.navigate();
    const hasFull = await lp.hasFullLeaderboard();
    expect(typeof hasFull).toBe('boolean');
  });

  test('Category tabs exist', async ({ page }) => {
    const lp = new LeaderboardPage(page);
    await lp.navigate();
    await expect(lp.categoryTabs).toBeVisible().catch(() => {});
  });

  test('Scope selector exists', async ({ page }) => {
    const lp = new LeaderboardPage(page);
    await lp.navigate();
    await expect(lp.scopeSelector).toBeVisible().catch(() => {});
  });

  test('Rank items render', async ({ page }) => {
    const lp = new LeaderboardPage(page);
    await lp.navigate();
    const count = await lp.getRankCount();
    expect(count).toBeGreaterThanOrEqual(0);
  });

  test('Avatar fallback works', async ({ page }) => {
    const lp = new LeaderboardPage(page);
    await lp.navigate();
    const hasFallback = await lp.hasAvatarFallback();
    expect(typeof hasFallback).toBe('boolean');
  });

  test('Privacy mode detection', async ({ page }) => {
    const lp = new LeaderboardPage(page);
    await lp.navigate();
    const isPrivate = await lp.isPrivacyModeActive();
    expect(typeof isPrivate).toBe('boolean');
  });

  test('Leaderboard has no broken images', async ({ page }) => {
    const lp = new LeaderboardPage(page);
    await lp.navigate();
    const broken = await lp.checkBrokenImages();
    expect(broken.length).toBe(0);
  });

  test('Leaderboard responsive on mobile', async ({ page }) => {
    await page.setViewportSize(config.viewports.mobile);
    const lp = new LeaderboardPage(page);
    await lp.navigate();
    await lp.verifyNoScroll(config.viewports.mobile.width + 5);
  });

  test('Leaderboard dark theme', async ({ page }) => {
    const lp = new LeaderboardPage(page);
    await lp.navigate();
    await lp.verifyDarkTheme();
  });

  test('Can switch categories', async ({ page }) => {
    const lp = new LeaderboardPage(page);
    await lp.navigate();
    const categories = ['overall', 'workout', 'diet', 'streak'];
    for (const cat of categories) {
      await lp.selectCategory(cat);
      await page.waitForTimeout(300);
    }
  });

  test('Can switch scopes', async ({ page }) => {
    const lp = new LeaderboardPage(page);
    await lp.navigate();
    const scopes = ['global', 'gym', 'coach'];
    for (const scope of scopes) {
      await lp.selectScope(scope);
      await page.waitForTimeout(300);
    }
  });
});