/**
 * ProgressPage — Page Object for trainee progress pages.
 */
const { BasePage } = require('./BasePage');

class ProgressPage extends BasePage {
  constructor(page, type = 'unified') {
    super(page);
    this.type = type;
    this.url = type === 'muscle' ? '/trainee-progress-muscle.html' :
               type === 'muscles' ? '/trainee-progress-muscles.html' :
               type === 'basic' ? '/trainee-progress.html' :
               '/trainee-progress-unified.html';
  }

  get charts() { return this.page.locator('canvas, .chart, [class*="chart"]'); }
  get overallScore() { return this.page.locator('[class*="score"], #overallScore, .overall-score'); }
  get adherenceBars() { return this.page.locator('.adherence-bar, [class*="adherence"]'); }
  get bodyMeasurements() { return this.page.locator('[class*="measurement"], #measurements'); }
  get workoutAdherence() { return this.page.locator('[class*="workout-adherence"], #workoutAdherence'); }
  get dietAdherence() { return this.page.locator('[class*="diet-adherence"], #dietAdherence'); }
  get weeklyProgress() { return this.page.locator('[class*="weekly"], #weeklyProgress'); }
  get monthlyProgress() { return this.page.locator('[class*="monthly"], #monthlyProgress'); }
  get loadingIndicator() { return this.page.locator('#progressLoading, .loading, .spinner'); }

  async navigate() {
    await this.goto(this.url);
  }

  async getChartCount() {
    return this.charts.count().catch(() => 0);
  }

  async hasOverallScore() {
    return this.overallScore.isVisible().catch(() => false);
  }

  async hasAdherenceBars() {
    return this.adherenceBars.first().isVisible().catch(() => false);
  }

  async hasBodyMeasurements() {
    return this.bodyMeasurements.isVisible().catch(() => false);
  }

  async hasWorkoutAdherence() {
    return this.workoutAdherence.isVisible().catch(() => false);
  }

  async hasDietAdherence() {
    return this.dietAdherence.isVisible().catch(() => false);
  }

  async hasWeeklyProgress() {
    return this.weeklyProgress.isVisible().catch(() => false);
  }

  async hasMonthlyProgress() {
    return this.monthlyProgress.isVisible().catch(() => false);
  }

  async isLoading() {
    return this.loadingIndicator.isVisible().catch(() => false);
  }
}

module.exports = { ProgressPage };