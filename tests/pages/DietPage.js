/**
 * DietPage — Page Object for the trainee diet page.
 */
const { BasePage } = require('./BasePage');

class DietPage extends BasePage {
  constructor(page) {
    super(page);
    this.url = '/trainee-diet.html';
  }

  get mealsList() { return this.page.locator('#mealsList, .meals-list, [class*="meal"]'); }
  get mealCards() { return this.page.locator('.meal-card, .meal-item, [class*="meal"]'); }
  get macrosGrid() { return this.page.locator('.macros-grid, .macro-card, [class*="macro"]'); }
  get nutritionBars() { return this.page.locator('.macro-bar-track, .macro-bar-fill, .progress-bar'); }
  get caloriesDisplay() { return this.page.locator('[class*="calories"], #caloriesDisplay'); }
  get proteinDisplay() { return this.page.locator('[class*="protein"], #proteinDisplay'); }
  get carbsDisplay() { return this.page.locator('[class*="carbs"], #carbsDisplay'); }
  get fatDisplay() { return this.page.locator('[class*="fat"], #fatDisplay'); }
  get waterButtons() { return this.page.locator('button:has-text("250"), button:has-text("500")'); }
  get waterProgress() { return this.page.locator('#waterProgress, .water-progress, [class*="water"]'); }
  get skipMealModal() { return this.page.locator('#skipMealModal, .skip-modal, [class*="skip"]'); }
  get skipReasonButtons() { return this.page.locator('#skipMealModal button, .skip-modal button, [class*="skip"] button'); }
  get coachNote() { return this.page.locator('#dietCoachNoteText, .coach-note, [class*="coach-note"]'); }
  get statsGrid() { return this.page.locator('.stats-grid, .diet-stats, [class*="stats"]'); }
  get completeMealButton() { return this.page.locator('button:has-text("Complete"), button:has-text("أكمل"), .complete-meal'); }

  async navigate() {
    await this.goto(this.url);
  }

  async getMealCount() {
    return this.mealCards.count().catch(() => 0);
  }

  async clickCompleteMeal(index = 0) {
    const btn = this.completeMealButton;
    if (await btn.isVisible().catch(() => false)) {
      await btn.click();
    }
  }

  async clickSkipMeal() {
    const skipBtn = this.page.locator('button:has-text("Skip"), button:has-text("تخطي")').first();
    if (await skipBtn.isVisible().catch(() => false)) {
      await skipBtn.click();
      await this.page.waitForTimeout(500);
    }
  }

  async selectSkipReason(reason) {
    if (await this.skipMealModal.isVisible().catch(() => false)) {
      const btn = this.skipMealModal.locator(`button:has-text("${reason}"), [data-reason="${reason}"]`);
      if (await btn.isVisible().catch(() => false)) {
        await btn.click();
      }
    }
  }

  async addWater(amount = 250) {
    const btn = this.page.locator(`button:has-text("${amount}")`);
    if (await btn.isVisible().catch(() => false)) {
      await btn.click();
    }
  }

  async getCalories() {
    if (await this.caloriesDisplay.isVisible().catch(() => false)) {
      return this.caloriesDisplay.textContent();
    }
    return null;
  }

  async hasWaterTracking() {
    return this.waterButtons.isVisible().catch(() => false);
  }

  async hasCoachNote() {
    return this.coachNote.isVisible().catch(() => false);
  }

  async hasNutritionBars() {
    return this.nutritionBars.first().isVisible().catch(() => false);
  }
}

module.exports = { DietPage };