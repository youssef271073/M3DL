/**
 * WorkoutPage — Page Object for the trainee workout page.
 */
const { BasePage } = require('./BasePage');

class WorkoutPage extends BasePage {
  constructor(page) {
    super(page);
    this.url = '/trainee-workout.html';
  }

  get workoutGrid() { return this.page.locator('#workoutGrid, .workout-grid, [class*="workout"]'); }
  get exerciseCards() { return this.page.locator('.exercise-card, [class*="exercise"], .workout-exercise'); }
  get warmupSection() { return this.page.locator('#warmupSection, .warmup, [class*="warmup"]'); }
  get timer() { return this.page.locator('#timer, .timer, [class*="timer"]'); }
  get pauseButton() { return this.page.locator('#pauseBtn, button:has-text("إيقاف"), button:has-text("Pause")'); }
  get resumeButton() { return this.page.locator('#resumeBtn, button:has-text("استئناف"), button:has-text("Resume")'); }
  get skipButton() { return this.page.locator('#skipBtn, button:has-text("تخطي"), button:has-text("Skip")'); }
  get finishSetButton() { return this.page.locator('#finishSetBtn, button:has-text("إنهاء"), button:has-text("Finish")'); }
  get rpeSelector() { return this.page.locator('#rpeSelector, .rpe-buttons, [class*="rpe"]'); }
  get overloadModal() { return this.page.locator('#overloadModal, .overload-modal, [class*="overload"]'); }
  get acceptOverloadButton() { return this.page.locator('#acceptOverload, button:has-text("قبول"), button:has-text("Accept")'); }
  get rejectOverloadButton() { return this.page.locator('#rejectOverload, button:has-text("رفض"), button:has-text("Reject")'); }
  get workoutSummary() { return this.page.locator('#workoutSummary, .workout-summary, [class*="summary"]'); }
  get reminderModal() { return this.page.locator('#reminderModal, .reminder-modal, [class*="reminder"]'); }
  get exerciseImages() { return this.page.locator('.exercise-image img, [class*="exercise"] img'); }

  async navigate() {
    await this.goto(this.url);
  }

  async clickPause() {
    if (await this.pauseButton.isVisible().catch(() => false)) {
      await this.pauseButton.click();
    }
  }

  async clickResume() {
    if (await this.resumeButton.isVisible().catch(() => false)) {
      await this.resumeButton.click();
    }
  }

  async clickSkip() {
    if (await this.skipButton.isVisible().catch(() => false)) {
      await this.skipButton.click();
    }
  }

  async clickFinishSet() {
    if (await this.finishSetButton.isVisible().catch(() => false)) {
      await this.finishSetButton.click();
    }
  }

  async selectRPE(value) {
    if (await this.rpeSelector.isVisible().catch(() => false)) {
      const btn = this.rpeSelector.locator(`button:has-text("${value}"), [data-rpe="${value}"]`);
      if (await btn.isVisible().catch(() => false)) {
        await btn.click();
      }
    }
  }

  async acceptOverload() {
    if (await this.acceptOverloadButton.isVisible().catch(() => false)) {
      await this.acceptOverloadButton.click();
    }
  }

  async rejectOverload() {
    if (await this.rejectOverloadButton.isVisible().catch(() => false)) {
      await this.rejectOverloadButton.click();
    }
  }

  async getExerciseCount() {
    return this.exerciseCards.count().catch(() => 0);
  }

  async hasWarmup() {
    return this.warmupSection.isVisible().catch(() => false);
  }

  async hasTimer() {
    return this.timer.isVisible().catch(() => false);
  }

  async hasWorkoutSummary() {
    return this.workoutSummary.isVisible().catch(() => false);
  }

  async verifyNoImagesOnFreeWeightExercises() {
    // Free-weight exercises should not have images
    const freeWeightCards = this.page.locator('.exercise-card.free-weight, [data-type="free-weight"]');
    const count = await freeWeightCards.count();
    for (let i = 0; i < count; i++) {
      const card = freeWeightCards.nth(i);
      const img = card.locator('img');
      await expect(img).toHaveCount(0);
    }
  }
}

module.exports = { WorkoutPage };