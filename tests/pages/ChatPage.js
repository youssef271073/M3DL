/**
 * ChatPage — Page Object for chat pages across all roles.
 */
const { BasePage } = require('./BasePage');

class ChatPage extends BasePage {
  constructor(page, role = 'trainee') {
    super(page);
    this.role = role;
    this.url = role === 'coach' ? '/coach-messages.html' :
               role === 'owner' ? '/owner-chat.html' :
               '/trainee-chat.html';
  }

  get conversationList() { return this.page.locator('#chatList, .chat-sidebar, .conversation-list'); }
  get messageInput() { return this.page.locator('#chatInput, .message-input, textarea, input[placeholder*="رسالة"]'); }
  get sendButton() { return this.page.locator('#sendBtn, button:has-text("إرسال"), button:has-text("Send"), .send-btn'); }
  get messagesContainer() { return this.page.locator('#chatMessages, .messages, .chat-messages'); }
  get typingIndicator() { return this.page.locator('.typing-indicator, [class*="typing"]'); }
  get readStatus() { return this.page.locator('.read-status, [class*="read"], .seen'); }
  get deliveredStatus() { return this.page.locator('.delivered-status, [class*="delivered"]'); }

  async navigate() {
    await this.goto(this.url);
  }

  async openConversation(index = 0) {
    const items = this.conversationList.locator('.conversation-item, .chat-item, li');
    if (await items.count() > 0) {
      await items.nth(index).click();
      await this.page.waitForTimeout(1000);
    }
  }

  async sendMessage(text) {
    await this.messageInput.fill(text);
    await this.sendButton.click();
    await this.page.waitForTimeout(500);
  }

  async getConversationCount() {
    return this.conversationList.locator('.conversation-item, .chat-item, li').count().catch(() => 0);
  }

  async hasTypingIndicator() {
    return this.typingIndicator.isVisible().catch(() => false);
  }

  async hasReadStatus() {
    return this.readStatus.isVisible().catch(() => false);
  }

  async hasDeliveredStatus() {
    return this.deliveredStatus.isVisible().catch(() => false);
  }

  async scrollToBottom() {
    await this.messagesContainer.evaluate(el => el.scrollTop = el.scrollHeight).catch(() => {});
  }

  async getMessageCount() {
    return this.messagesContainer.locator('.message, .msg, [class*="message"]').count().catch(() => 0);
  }
}

module.exports = { ChatPage };