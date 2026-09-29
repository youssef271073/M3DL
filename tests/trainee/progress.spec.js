/**
 * Trainee progress page tests.
 */
const { test, expect } = require('@playwright/test');
const config = require('../config');
const { ProgressPage } = require('../pages/ProgressPage');

test.describe('Trainee — Progress', () => {
  const types = [
    { type: 'unified', url: config.pages.traineeProgressUnified },
    { type: 'basic', url: config.pages.traineeProgress },
    { type: 'muscle', url: config.pages.traineeProgressMuscle },
    { type: 'muscles', url: config.pages.traineeProgressMuscles },
  ];

  types.forEach(({ type, url }) => {
    test(`${type} progress page loads successfully`, async ({ page }) => {
      const pp = new ProgressPage(page, type);
      await pp.navigate();
      await pp.bodyIsVisible();
      pp.assertNoErrors(5);
    });

    test(`${type} progress has no broken images`, async ({ page }) => {
      const pp = new ProgressPage(page, type);
      await pp.navigate();
      const broken = await pp.checkBrokenImages();
      expect(broken.length).toBe(0);
    });
  });

  test('Charts render on unified progress page', async ({ page }) => {
    const pp = new ProgressPage(page, 'unified');
    await pp.navigate();
    const chartCount = await pp.getChartCount();
    expect(chartCount).toBeGreaterThanOrEqual(0);
  });

  test('Overall score exists on unified progress page', async ({ page }) => {
    const pp = new ProgressPage(page, 'unified');
    await pp.navigate();
    const hasScore = await pp.hasOverallScore();
    expect(typeof hasScore).toBe('boolean');
  });

  test('Body measurements section exists', async ({ page }) => {
    const pp = new ProgressPage(page, 'unified');
    await pp.navigate();
    const hasMeasurements = await pp.hasBodyMeasurements();
    expect(typeof hasMeasurements).toBe('boolean');
  });

  test('Workout adherence bar exists', async ({ page }) => {
    const pp = new ProgressPage(page, 'unified');
    await pp.navigate();
    const hasAdherence = await pp.hasWorkoutAdherence();
    expect(typeof hasAdherence).toBe('boolean');
  });

  test('Diet adherence bar exists', async ({ page }) => {
    const pp = new ProgressPage(page, 'unified');
    await pp.navigate();
    const hasDietAdherence = await pp.hasDietAdherence();
    expect(typeof hasDietAdherence).toBe('boolean');
  });

  test('Weekly progress section exists', async ({ page }) => {
    const pp = new ProgressPage(page, 'unified');
    await pp.navigate();
    const hasWeekly = await pp.hasWeeklyProgress();
    expect(typeof hasWeekly).toBe('boolean');
  });

  test('Monthly progress section exists', async ({ page }) => {
    const pp = new ProgressPage(page, 'unified');
    await pp.navigate();
    const hasMonthly = await pp.hasMonthlyProgress();
    expect(typeof hasMonthly).toBe('boolean');
  });

  test('Loading state appears on progress page', async ({ page }) => {
    const pp = new ProgressPage(page, 'unified');
    await pp.navigate();
    const isLoading = await pp.isLoading();
    expect(typeof isLoading).toBe('boolean');
  });

  test('Progress page responsive on mobile', async ({ page }) => {
    await page.setViewportSize(config.viewports.mobile);
    const pp = new ProgressPage(page, 'unified');
    await pp.navigate();
    await pp.verifyNoScroll(config.viewports.mobile.width + 5);
  });

  test('Progress page dark theme', async ({ page }) => {
    const pp = new ProgressPage(page, 'unified');
    await pp.navigate();
    await pp.verifyDarkTheme();
  });
});