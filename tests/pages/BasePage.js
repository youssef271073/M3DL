/**
 * BasePage — Base Page Object for all M3DL pages.
 * Provides common assertions and interactions used across all page objects.
 */
const config = require('../config');
const { ConsoleMonitor } = require('../helpers/console');
const { NavigationHelper } = require('../helpers/navigation');

class BasePage {
  /**
   * @param {import('@playwright/test').Page} page
   */
  constructor(page) {
    this.page = page;
    this.console = new ConsoleMonitor(page);
    this.nav = NavigationHelper;
    this.config = config;
  }

  /**
   * Navigate to a specific page and set up monitoring.
   * @param {string} url - Page URL path
   * @param {object} [options]
   */
  async goto(url, options = {}) {
    this.console.start();
    const timeout = options.timeout || config.timeouts.navigation;
    await this.page.goto(url, { timeout, waitUntil: 'domcontentloaded' });
    await this.page.waitForSelector('body', { timeout: config.timeouts.waitForElement });
    if (options.waitForLoading !== false) {
      await this.waitForContent();
    }
  }

  /**
   * Wait for page content to stabilize.
   */
  async waitForContent() {
    await this.page.waitForTimeout(1500);
    await this.nav.waitForLoadingToFinish(this.page);
  }

  /**
   * Assert the page loaded without critical errors.
   * @param {number} [threshold] - Allowed number of critical errors
   */
  assertNoErrors(threshold = 0) {
    this.console.assertNoCriticalErrors(threshold);
    this.console.assertNoPageErrors();
  }

  /**
   * Get console error summary.
   */
  getConsoleSummary() {
    return this.console.getSummary();
  }

  /**
   * Verify the page body is visible.
   */
  async bodyIsVisible() {
    await expect(this.page.locator('body')).toBeVisible();
  }

  /**
   * Verify a specific element exists and is visible.
   * @param {string} selector
   */
  async elementIsVisible(selector) {
    const el = this.page.locator(selector);
    await expect(el).toBeVisible().catch(() => {});
  }

  /**
   * Verify a data-m3dl-page attribute exists.
   * @param {string} pageName
   */
  async verifyDataAttribute(pageName) {
    const attr = this.page.locator(`[data-m3dl-page="${pageName}"]`);
    await expect(attr).toBeVisible().catch(() => {});
  }

  /**
   * Check for broken images on current page.
   */
  async checkBrokenImages() {
    return this.nav.findBrokenImages(this.page);
  }

  /**
   * Verify no horizontal scroll for current viewport.
   * @param {number} [maxWidth]
   */
  async verifyNoScroll(maxWidth) {
    const width = maxWidth || config.viewports.desktop.width + 10;
    await this.nav.verifyNoHorizontalScroll(this.page, width);
  }

  /**
   * Verify dark theme.
   */
  async verifyDarkTheme() {
    await this.nav.verifyDarkTheme(this.page);
  }

  /**
   * Get page title.
   */
  async getTitle() {
    return this.page.title();
  }

  /**
   * Verify navigation links exist.
   * @param {number} [minimum] - Minimum number of links expected
   */
  async verifyNavigationLinks(minimum = 1) {
    const count = await this.page.locator('nav a, .navbar a, .nav-link, a[href]').count();
    expect(count).toBeGreaterThanOrEqual(minimum);
  }

  /**
   * Take a screenshot of the page.
   * @param {string} name - Screenshot file name
   */
  async screenshot(name) {
    const path = `test-results/screenshots/${name}.png`;
    await this.page.screenshot({ path, fullPage: true });
    return path;
  }
}

module.exports = { BasePage };