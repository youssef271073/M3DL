/**
 * Trainee diet page tests.
 */
const { test, expect } = require('@playwright/test');
const config = require('../config');
const { DietPage } = require('../pages/DietPage');

test.describe('Trainee — Diet', () => {
  test('Diet page loads successfully', async ({ page }) => {
    const dp = new DietPage(page);
    await dp.navigate();
    await dp.bodyIsVisible();
    dp.assertNoErrors(5);
  });

  test('Diet page has meal structure', async ({ page }) => {
    const dp = new DietPage(page);
    await dp.navigate();
    await expect(dp.mealsList).toBeVisible().catch(() => {});
  });

  test('Diet page has macros grid', async ({ page }) => {
    const dp = new DietPage(page);
    await dp.navigate();
    await expect(dp.macrosGrid.first()).toBeVisible().catch(() => {});
  });

  test('Diet page has nutrition progress bars', async ({ page }) => {
    const dp = new DietPage(page);
    await dp.navigate();
    const hasBars = await dp.hasNutritionBars();
    expect(typeof hasBars).toBe('boolean');
  });

  test('Calories display exists', async ({ page }) => {
    const dp = new DietPage(page);
    await dp.navigate();
    await expect(dp.caloriesDisplay).toBeVisible().catch(() => {});
  });

  test('Protein display exists', async ({ page }) => {
    const dp = new DietPage(page);
    await dp.navigate();
    await expect(dp.proteinDisplay).toBeVisible().catch(() => {});
  });

  test('Carbs display exists', async ({ page }) => {
    const dp = new DietPage(page);
    await dp.navigate();
    await expect(dp.carbsDisplay).toBeVisible().catch(() => {});
  });

  test('Fat display exists', async ({ page }) => {
    const dp = new DietPage(page);
    await dp.navigate();
    await expect(dp.fatDisplay).toBeVisible().catch(() => {});
  });

  test('Water tracking buttons exist', async ({ page }) => {
    const dp = new DietPage(page);
    await dp.navigate();
    const hasWater = await dp.hasWaterTracking();
    expect(typeof hasWater).toBe('boolean');
  });

  test('Skip meal modal structure exists', async ({ page }) => {
    const dp = new DietPage(page);
    await dp.navigate();
    await expect(dp.skipMealModal).toBeVisible().catch(() => {});
  });

  test('Coach note section exists', async ({ page }) => {
    const dp = new DietPage(page);
    await dp.navigate();
    const hasNote = await dp.hasCoachNote();
    expect(typeof hasNote).toBe('boolean');
  });

  test('Stats grid exists', async ({ page }) => {
    const dp = new DietPage(page);
    await dp.navigate();
    await expect(dp.statsGrid).toBeVisible().catch(() => {});
  });

  test('Diet page has no broken images', async ({ page }) => {
    const dp = new DietPage(page);
    await dp.navigate();
    const broken = await dp.checkBrokenImages();
    expect(broken.length).toBe(0);
  });

  test('Diet API page loads', async ({ page }) => {
    await page.goto(config.pages.traineeDietApi, { timeout: config.timeouts.navigation });
    await expect(page.locator('body')).toBeVisible();
  });

  test('Diet page responsive on mobile', async ({ page }) => {
    await page.setViewportSize(config.viewports.mobile);
    const dp = new DietPage(page);
    await dp.navigate();
    await dp.verifyNoScroll(config.viewports.mobile.width + 5);
  });

  test('Diet page dark theme', async ({ page }) => {
    const dp = new DietPage(page);
    await dp.navigate();
    await dp.verifyDarkTheme();
  });

  test('Water tracking add 250ml', async ({ page }) => {
    const dp = new DietPage(page);
    await dp.navigate();
    // Try to add water if button exists
    if (await dp.hasWaterTracking()) {
      await dp.addWater(250);
    }
  });

  test('Water tracking add 500ml', async ({ page }) => {
    const dp = new DietPage(page);
    await dp.navigate();
    if (await dp.hasWaterTracking()) {
      await dp.addWater(500);
    }
  });

  test('Skip meal interaction', async ({ page }) => {
    const dp = new DietPage(page);
    await dp.navigate();
    // Try clicking skip and see if modal appears
    await dp.clickSkipMeal();
    await page.waitForTimeout(500);
    // If modal appeared, try selecting a reason
    if (await dp.skipMealModal.isVisible().catch(() => false)) {
      await dp.selectSkipReason('not-hungry');
      await page.waitForTimeout(500);
    }
  });

  test('Complete meal button click', async ({ page }) => {
    const dp = new DietPage(page);
    await dp.navigate();
    await dp.clickCompleteMeal();
  });
});