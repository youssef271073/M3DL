/**
 * LeaderboardPage — Page Object for the trainee leaderboard page.
 */
const { BasePage } = require('./BasePage');

class LeaderboardPage extends BasePage {
  constructor(page) {
    super(page);
    this.url = '/trainee-leaderboard.html';
  }

  get top5() { return this.page.locator('.top-three, .top-5, [class*="top"]'); }
  get fullLeaderboard() { return this.page.locator('.leaderboard-list, .ranking-list, #leaderboardList'); }
  get categoryTabs() { return this.page.locator('.category-tabs, [class*="category"], .tab'); }
  get scopeSelector() { return this.page.locator('#scopeSelector, .scope-selector, [class*="scope"]'); }
  get avatarImages() { return this.page.locator('.avatar img, [class*="avatar"] img'); }
  get rankItems() { return this.page.locator('.rank-item, .leaderboard-item, .ranking-row'); }

  async navigate() {
    await this.goto(this.url);
  }

  async selectCategory(category) {
    const tab = this.categoryTabs.locator(`button:has-text("${category}"), [data-category="${category}"]`);
    if (await tab.isVisible().catch(() => false)) {
      await tab.click();
      await this.page.waitForTimeout(500);
    }
  }

  async selectScope(scope) {
    const option = this.scopeSelector.locator(`option[value="${scope}"], button:has-text("${scope}")`);
    if (await option.isVisible().catch(() => false)) {
      await option.click();
      await this.page.waitForTimeout(500);
    }
  }

  async getRankCount() {
    return this.rankItems.count().catch(() => 0);
  }

  async hasTop5() {
    return this.top5.isVisible().catch(() => false);
  }

  async hasFullLeaderboard() {
    return this.fullLeaderboard.isVisible().catch(() => false);
  }

  async hasAvatarFallback() {
    // Check if any avatar has a fallback (no src or broken)
    return this.page.evaluate(() => {
      return Array.from(document.querySelectorAll('.avatar img, [class*="avatar"] img'))
        .some(img => !img.getAttribute('src') || img.getAttribute('src') === '' || !img.complete);
    }).catch(() => false);
  }

  async isPrivacyModeActive() {
    const body = await this.page.evaluate(() => document.body.textContent || '');
    return body.includes('خاص') || body.includes('private') || body.includes('مخفي');
  }
}

module.exports = { LeaderboardPage };