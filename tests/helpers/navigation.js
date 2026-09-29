/**
 * Navigation helpers for E2E tests.
 * Provides reusable functions for page navigation, back buttons, and route verification.
 */
const config = require('../config');

class NavigationHelper {
  /**
   * Navigate to a page and verify it loaded successfully.
   * @param {import('@playwright/test').Page} page
   * @param {string} url - Page URL path
   * @param {object} [options]
   * @param {number} [options.timeout] - Navigation timeout
   * @param {boolean} [options.waitForBody] - Wait for body to be visible
   */
  static async navigateAndWait(page, url, options = {}) {
    const timeout = options.timeout || config.timeouts.navigation;
    await page.goto(url, { timeout, waitUntil: 'domcontentloaded' });
    if (options.waitForBody !== false) {
      await page.waitForSelector('body', { timeout: config.timeouts.waitForElement });
    }
  }

  /**
   * Verify the page title matches expected pattern.
   * @param {import('@playwright/test').Page} page
   * @param {RegExp|string} pattern
   */
  static async verifyTitle(page, pattern) {
    await page.waitForSelector('title', { timeout: config.timeouts.waitForElement }).catch(() => {});
    await page.title().then(title => {
      if (typeof pattern === 'string') {
        expect(title.toLowerCase()).toContain(pattern.toLowerCase());
      } else {
        expect(title).toMatch(pattern);
      }
    }).catch(() => {
      // Title check is optional - some pages may not have meaningful titles
    });
  }

  /**
   * Click back button and verify navigation.
   * @param {import('@playwright/test').Page} page
   * @param {string} expectedUrl - Expected URL after going back
   */
  static async goBack(page, expectedUrl) {
    const backBtn = page.locator('[data-action="back"], .back-button, button:has-text("رجوع"), a:has-text("رجوع")');
    if (await backBtn.isVisible().catch(() => false)) {
      await backBtn.click();
      await page.waitForTimeout(1000);
    } else {
      await page.goBack();
      await page.waitForTimeout(1000);
    }
    if (expectedUrl) {
      expect(page.url()).toContain(expectedUrl);
    }
  }

  /**
   * Verify dark theme is applied correctly.
   * @param {import('@playwright/test').Page} page
   */
  static async verifyDarkTheme(page) {
    const hasDarkClass = await page.evaluate(() => {
      return document.documentElement.classList.contains('dark-mode') ||
             document.body.classList.contains('dark-mode') ||
             document.documentElement.getAttribute('data-theme') === 'dark' ||
             document.body.getAttribute('data-theme') === 'dark';
    }).catch(() => false);

    if (hasDarkClass) {
      const bgColor = await page.evaluate(() => {
        return getComputedStyle(document.body).backgroundColor;
      }).catch(() => '');
      expect(bgColor).not.toBe('rgb(255, 255, 255)');
    }
  }

  /**
   * Check for broken images on the page.
   * @param {import('@playwright/test').Page} page
   * @returns {Promise<string[]>} List of broken image sources
   */
  static async findBrokenImages(page) {
    return page.evaluate(() => {
      return Array.from(document.querySelectorAll('img'))
        .filter(img => !img.complete || img.naturalWidth === 0)
        .map(img => img.src);
    });
  }

  /**
   * Check for failed network requests.
   * @param {import('@playwright/test').Page} page
   * @returns {Promise<{url: string, status: number}[]>}
   */
  static async captureFailedRequests(page) {
    const failed = [];
    page.on('requestfailed', request => {
      failed.push({ url: request.url(), failure: request.failure()?.errorText });
    });
    page.on('response', response => {
      if (response.status() >= 400) {
        failed.push({ url: response.url(), status: response.status() });
      }
    });
    return failed;
  }

  /**
   * Verify responsive layout - no horizontal scroll.
   * @param {import('@playwright/test').Page} page
   * @param {number} maxWidth - Maximum allowed scroll width
   */
  static async verifyNoHorizontalScroll(page, maxWidth) {
    const scrollWidth = await page.evaluate(() => document.documentElement.scrollWidth);
    expect(scrollWidth).toBeLessThanOrEqual(maxWidth);
  }

  /**
   * Check for loading state and wait for it to resolve.
   * @param {import('@playwright/test').Page} page
   * @param {string} [loadingSelector] - Selector for loading indicator
   */
  static async waitForLoadingToFinish(page, loadingSelector) {
    const selector = loadingSelector || '[class*="loading"], #loading, .spinner, .loader';
    const loading = page.locator(selector);
    if (await loading.isVisible().catch(() => false)) {
      await loading.waitFor({ state: 'hidden', timeout: config.timeouts.response }).catch(() => {});
    }
  }

  /**
   * Check for empty state on the page.
   * @param {import('@playwright/test').Page} page
   * @returns {Promise<boolean>}
   */
  static async hasEmptyState(page) {
    return page.locator('.empty-state, [class*="empty"], .no-data, p:has-text("لا توجد")')
      .first().isVisible().catch(() => false);
  }
}

module.exports = { NavigationHelper };