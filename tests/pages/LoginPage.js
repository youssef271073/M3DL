/**
 * LoginPage — Page Object for login pages across all roles.
 */
const { BasePage } = require('./BasePage');

class LoginPage extends BasePage {
  constructor(page, role = 'trainee') {
    super(page);
    this.role = role;
    this.url = role === 'coach' ? '/login-coach.html' :
               role === 'owner' ? '/login-owner.html' :
               '/login-trainee.html';
  }

  get emailInput() { return this.page.locator('input[type="email"], input[type="text"]').first(); }
  get passwordInput() { return this.page.locator('input[type="password"]'); }
  get submitButton() { return this.page.locator('button[type="submit"], button:has-text("دخول"), button:has-text("Login")').first(); }
  get errorMessage() { return this.page.locator('.error-message, .alert-error, [class*="error"]'); }
  get form() { return this.page.locator('form'); }
  get forgotPasswordLink() { return this.page.locator('a:has-text("نسيت"), a:has-text("forgot"), a[href*="forgot"]'); }
  get registerLink() { return this.page.locator('a:has-text("إنشاء"), a:has-text("Register"), a[href*="create-account"]'); }

  async navigate() {
    await this.goto(this.url);
  }

  async login(email, password) {
    await this.emailInput.fill(email);
    await this.passwordInput.fill(password);
    await this.submitButton.click();
    await this.page.waitForTimeout(2000);
  }

  async getErrorMessage() {
    if (await this.errorMessage.isVisible().catch(() => false)) {
      return this.errorMessage.textContent();
    }
    return null;
  }

  async isLoginPage() {
    return this.page.url().includes('login');
  }

  async isLoggedIn() {
    const url = this.page.url();
    return !url.includes('login') && !url.includes('index') && url !== this.config.baseURL + '/';
  }
}

module.exports = { LoginPage };