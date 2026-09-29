/**
 * NotificationPage — Page Object for the notification center page.
 */
const { BasePage } = require('./BasePage');

class NotificationPage extends BasePage {
  constructor(page) {
    super(page);
    this.url = '/notification-center.html';
  }

  get notificationList() { return this.page.locator('#notificationList, .notifications-list, [class*="notification"]'); }
  get unreadBadge() { return this.page.locator('.unread-badge, [class*="unread"], .badge'); }
  get markReadButton() { return this.page.locator('button:has-text("Read"), button:has-text("مقروء"), .mark-read'); }
  get deleteButton() { return this.page.locator('button:has-text("Delete"), button:has-text("حذف"), .delete-btn'); }
  get deleteAllButton() { return this.page.locator('button:has-text("Delete All"), button:has-text("حذف الكل")'); }
  get searchInput() { return this.page.locator('#notificationSearch, input[placeholder*="بحث"], input[type="search"]'); }
  get filterDropdown() { return this.page.locator('#notificationFilter, select, .filter-dropdown'); }
  get emptyState() { return this.page.locator('.empty-state, [class*="empty"], .no-notifications'); }
  get notificationItems() { return this.page.locator('.notification-item, .notif-item, [class*="notif"]'); }

  async navigate() {
    await this.goto(this.url);
  }

  async getNotificationCount() {
    return this.notificationItems.count().catch(() => 0);
  }

  async hasUnreadBadge() {
    return this.unreadBadge.isVisible().catch(() => false);
  }

  async clickMarkRead(index = 0) {
    if (await this.notificationItems.count() > index) {
      const btn = this.notificationItems.nth(index).locator('button:has-text("Read"), button:has-text("مقروء"), .mark-read');
      if (await btn.isVisible().catch(() => false)) {
        await btn.click();
      }
    }
  }

  async clickDelete(index = 0) {
    if (await this.notificationItems.count() > index) {
      const btn = this.notificationItems.nth(index).locator('button:has-text("Delete"), button:has-text("حذف"), .delete-btn');
      if (await btn.isVisible().catch(() => false)) {
        await btn.click();
      }
    }
  }

  async clickDeleteAll() {
    if (await this.deleteAllButton.isVisible().catch(() => false)) {
      await this.deleteAllButton.click();
    }
  }

  async search(text) {
    if (await this.searchInput.isVisible().catch(() => false)) {
      await this.searchInput.fill(text);
      await this.page.waitForTimeout(500);
    }
  }

  async selectFilter(filterText) {
    if (await this.filterDropdown.isVisible().catch(() => false)) {
      const isSelect = await this.filterDropdown.evaluate(el => el.tagName === 'SELECT').catch(() => false);
      if (isSelect) {
        await this.filterDropdown.selectOption({ label: filterText });
      } else {
        const option = this.filterDropdown.locator(`option:has-text("${filterText}"), button:has-text("${filterText}")`);
        if (await option.isVisible().catch(() => false)) {
          await option.click();
        }
      }
    }
  }

  async isEmpty() {
    return this.emptyState.isVisible().catch(() => false);
  }
}

module.exports = { NotificationPage };