/**
 * SettingsPage — Page Object for profile and settings pages.
 */
const { BasePage } = require('./BasePage');

class SettingsPage extends BasePage {
  constructor(page, role = 'trainee') {
    super(page);
    this.role = role;
    this.url = role === 'coach' ? '/coach-myacc.html' :
               role === 'owner' ? '/owner-settings.html' :
               role === 'superOwner' ? '/my-profile-super-owner.html' :
               '/trainee-myacc.html';
  }

  get nameInput() { return this.page.locator('#name, input[name="name"], input[placeholder*="الاسم"]'); }
  get emailInput() { return this.page.locator('#email, input[name="email"], input[type="email"]'); }
  get phoneInput() { return this.page.locator('#phone, input[name="phone"], input[placeholder*="هاتف"]'); }
  get saveButton() { return this.page.locator('#saveProfileBtn, button:has-text("حفظ"), button:has-text("Save")'); }
  get avatarUpload() { return this.page.locator('#avatarUpload, input[type="file"], .avatar-upload'); }
  get avatarImage() { return this.page.locator('.avatar img, #avatarImg, [class*="avatar"] img'); }
  get removeAvatarButton() { return this.page.locator('button:has-text("إزالة"), button:has-text("Remove"), #removeAvatarBtn'); }
  get privacyToggle() { return this.page.locator('#privacyToggle, [name="is_public"], .privacy-toggle'); }
  get waterSettingsSection() { return this.page.locator('#waterSettingsSection, [class*="water-setting"]'); }
  get waterToggle() { return this.page.locator('#waterToggle, [name="water_intake_enabled"]'); }
  get waterGoalInput() { return this.page.locator('#dailyWaterGoal, [name="daily_water_goal"]'); }
  get saveWaterButton() { return this.page.locator('#saveWaterSettingsBtn, button:has-text("Save Water")'); }
  get reminderSettings() { return this.page.locator('#reminderSettings, [class*="reminder"]'); }
  get workoutReminderToggle() { return this.page.locator('#workoutReminder, [name="workout_reminder"]'); }
  get dietReminderToggle() { return this.page.locator('#dietReminder, [name="diet_reminder"]'); }

  async navigate() {
    await this.goto(this.url);
  }

  async updateProfile(data) {
    if (data.name && await this.nameInput.isVisible().catch(() => false)) {
      await this.nameInput.fill(data.name);
    }
    if (data.phone && await this.phoneInput.isVisible().catch(() => false)) {
      await this.phoneInput.fill(data.phone);
    }
    if (await this.saveButton.isVisible().catch(() => false)) {
      await this.saveButton.click();
      await this.page.waitForTimeout(1000);
    }
  }

  async togglePrivacy() {
    if (await this.privacyToggle.isVisible().catch(() => false)) {
      await this.privacyToggle.click();
    }
  }

  async uploadAvatar(filePath) {
    if (await this.avatarUpload.isVisible().catch(() => false)) {
      await this.avatarUpload.setInputFiles(filePath);
      await this.page.waitForTimeout(2000);
    }
  }

  async removeAvatar() {
    if (await this.removeAvatarButton.isVisible().catch(() => false)) {
      await this.removeAvatarButton.click();
      await this.page.waitForTimeout(1000);
    }
  }

  async hasWaterSettings() {
    return this.waterSettingsSection.isVisible().catch(() => false);
  }

  async setWaterGoal(ml) {
    if (await this.waterGoalInput.isVisible().catch(() => false)) {
      await this.waterGoalInput.fill(ml.toString());
    }
    if (await this.saveWaterButton.isVisible().catch(() => false)) {
      await this.saveWaterButton.click();
    }
  }

  async toggleWaterTracking() {
    if (await this.waterToggle.isVisible().catch(() => false)) {
      await this.waterToggle.click();
    }
  }
}

module.exports = { SettingsPage };