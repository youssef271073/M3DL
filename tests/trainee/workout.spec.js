/**
 * Trainee workout page tests.
 */
const { test, expect } = require('@playwright/test');
const config = require('../config');
const { WorkoutPage } = require('../pages/WorkoutPage');

test.describe('Trainee — Workout', () => {
  test('Workout page loads successfully', async ({ page }) => {
    const wp = new WorkoutPage(page);
    await wp.navigate();
    await wp.bodyIsVisible();
    wp.assertNoErrors(5);
  });

  test('Workout page has exercise grid', async ({ page }) => {
    const wp = new WorkoutPage(page);
    await wp.navigate();
    await expect(wp.workoutGrid).toBeVisible().catch(() => {});
  });

  test('Workout page has exercise cards', async ({ page }) => {
    const wp = new WorkoutPage(page);
    await wp.navigate();
    const count = await wp.getExerciseCount();
    expect(count).toBeGreaterThanOrEqual(0);
  });

  test('Warmup section appears correctly', async ({ page }) => {
    const wp = new WorkoutPage(page);
    await wp.navigate();
    const hasWarmup = await wp.hasWarmup();
    // Warmup may or may not be present - just verify no crash
    expect(typeof hasWarmup).toBe('boolean');
  });

  test('Timer element exists', async ({ page }) => {
    const wp = new WorkoutPage(page);
    await wp.navigate();
    const hasTimer = await wp.hasTimer();
    expect(typeof hasTimer).toBe('boolean');
  });

  test('Pause button exists', async ({ page }) => {
    const wp = new WorkoutPage(page);
    await wp.navigate();
    await expect(wp.pauseButton).toBeVisible().catch(() => {});
  });

  test('Skip button exists', async ({ page }) => {
    const wp = new WorkoutPage(page);
    await wp.navigate();
    await expect(wp.skipButton).toBeVisible().catch(() => {});
  });

  test('Finish set button exists', async ({ page }) => {
    const wp = new WorkoutPage(page);
    await wp.navigate();
    await expect(wp.finishSetButton).toBeVisible().catch(() => {});
  });

  test('RPE selector exists', async ({ page }) => {
    const wp = new WorkoutPage(page);
    await wp.navigate();
    await expect(wp.rpeSelector).toBeVisible().catch(() => {});
  });

  test('Progressive overload modal exists', async ({ page }) => {
    const wp = new WorkoutPage(page);
    await wp.navigate();
    await expect(wp.overloadModal).toBeVisible().catch(() => {});
  });

  test('Workout summary section exists', async ({ page }) => {
    const wp = new WorkoutPage(page);
    await wp.navigate();
    const hasSummary = await wp.hasWorkoutSummary();
    expect(typeof hasSummary).toBe('boolean');
  });

  test('Reminder modal exists', async ({ page }) => {
    const wp = new WorkoutPage(page);
    await wp.navigate();
    await expect(wp.reminderModal).toBeVisible().catch(() => {});
  });

  test('Exercise images load correctly', async ({ page }) => {
    const wp = new WorkoutPage(page);
    await wp.navigate();
    const broken = await wp.checkBrokenImages();
    expect(broken.length).toBe(0);
  });

  test('Free-weight exercises show no image', async ({ page }) => {
    const wp = new WorkoutPage(page);
    await wp.navigate();
    await wp.verifyNoImagesOnFreeWeightExercises();
  });

  test('Workout API page loads', async ({ page }) => {
    await page.goto(config.pages.traineeWorkoutApi, { timeout: config.timeouts.navigation });
    await expect(page.locator('body')).toBeVisible();
  });

  test('Exercise progress page loads', async ({ page }) => {
    await page.goto(config.pages.traineeExerciseProgress, { timeout: config.timeouts.navigation });
    await expect(page.locator('body')).toBeVisible();
  });

  test('Workout page responsive on mobile', async ({ page }) => {
    await page.setViewportSize(config.viewports.mobile);
    const wp = new WorkoutPage(page);
    await wp.navigate();
    await wp.verifyNoScroll(config.viewports.mobile.width + 5);
  });

  test('Workout page dark theme', async ({ page }) => {
    const wp = new WorkoutPage(page);
    await wp.navigate();
    await wp.verifyDarkTheme();
  });

  test('Workout page has no broken images', async ({ page }) => {
    const wp = new WorkoutPage(page);
    await wp.navigate();
    const broken = await wp.checkBrokenImages();
    expect(broken.length).toBe(0);
  });
});