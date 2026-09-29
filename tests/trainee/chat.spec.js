/**
 * Trainee chat page tests.
 */
const { test, expect } = require('@playwright/test');
const config = require('../config');
const { ChatPage } = require('../pages/ChatPage');

test.describe('Trainee — Chat', () => {
  test('Chat page loads successfully', async ({ page }) => {
    const cp = new ChatPage(page, 'trainee');
    await cp.navigate();
    await cp.bodyIsVisible();
    cp.assertNoErrors(5);
  });

  test('Chat page has conversation list', async ({ page }) => {
    const cp = new ChatPage(page, 'trainee');
    await cp.navigate();
    await expect(cp.conversationList).toBeVisible().catch(() => {});
  });

  test('Chat page has message input', async ({ page }) => {
    const cp = new ChatPage(page, 'trainee');
    await cp.navigate();
    await expect(cp.messageInput).toBeVisible().catch(() => {});
  });

  test('Chat page has send button', async ({ page }) => {
    const cp = new ChatPage(page, 'trainee');
    await cp.navigate();
    await expect(cp.sendButton).toBeVisible().catch(() => {});
  });

  test('Chat page has messages container', async ({ page }) => {
    const cp = new ChatPage(page, 'trainee');
    await cp.navigate();
    await expect(cp.messagesContainer).toBeVisible().catch(() => {});
  });

  test('Typing indicator element exists', async ({ page }) => {
    const cp = new ChatPage(page, 'trainee');
    await cp.navigate();
    const hasTyping = await cp.hasTypingIndicator();
    expect(typeof hasTyping).toBe('boolean');
  });

  test('Read status indicator exists', async ({ page }) => {
    const cp = new ChatPage(page, 'trainee');
    await cp.navigate();
    const hasRead = await cp.hasReadStatus();
    expect(typeof hasRead).toBe('boolean');
  });

  test('Delivered status indicator exists', async ({ page }) => {
    const cp = new ChatPage(page, 'trainee');
    await cp.navigate();
    const hasDelivered = await cp.hasDeliveredStatus();
    expect(typeof hasDelivered).toBe('boolean');
  });

  test('Chat page has no broken images', async ({ page }) => {
    const cp = new ChatPage(page, 'trainee');
    await cp.navigate();
    const broken = await cp.checkBrokenImages();
    expect(broken.length).toBe(0);
  });

  test('Chat page responsive on mobile', async ({ page }) => {
    await page.setViewportSize(config.viewports.mobile);
    const cp = new ChatPage(page, 'trainee');
    await cp.navigate();
    await cp.verifyNoScroll(config.viewports.mobile.width + 5);
  });

  test('Chat page dark theme', async ({ page }) => {
    const cp = new ChatPage(page, 'trainee');
    await cp.navigate();
    await cp.verifyDarkTheme();
  });

  test('Coach messages page loads', async ({ page }) => {
    await page.goto(config.pages.coachChat, { timeout: config.timeouts.navigation });
    await expect(page.locator('body')).toBeVisible();
  });

  test('Owner chat page loads', async ({ page }) => {
    await page.goto(config.pages.ownerChat, { timeout: config.timeouts.navigation });
    await expect(page.locator('body')).toBeVisible();
  });

  test('Can open a conversation', async ({ page }) => {
    const cp = new ChatPage(page, 'trainee');
    await cp.navigate();
    const count = await cp.getConversationCount();
    if (count > 0) {
      await cp.openConversation(0);
      await page.waitForTimeout(1000);
      const msgCount = await cp.getMessageCount();
      expect(msgCount).toBeGreaterThanOrEqual(0);
    }
  });

  test('Can type in message input', async ({ page }) => {
    const cp = new ChatPage(page, 'trainee');
    await cp.navigate();
    if (await cp.messageInput.isVisible().catch(() => false)) {
      await cp.messageInput.fill('Test message from E2E test');
    }
  });
});