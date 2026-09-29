/**
 * Visual screenshot tests.
 * Takes screenshots of every important page for visual regression detection.
 */
const { test, expect } = require('@playwright/test');
const config = require('../config');

test.describe('Visual — Screenshot Capture', () => {
  const pagesToCapture = [
    // Landing & Auth
    { url: config.pages.landing, name: '00-landing' },
    { url: config.pages.loginTrainee, name: '01-login-trainee' },
    { url: config.pages.loginCoach, name: '02-login-coach' },
    { url: config.pages.loginOwner, name: '03-login-owner' },
    { url: config.pages.registerTrainee, name: '04-register-trainee' },
    { url: config.pages.forgotPassword, name: '05-forgot-password' },

    // Trainee pages
    { url: config.pages.traineeHome, name: '10-trainee-home' },
    { url: config.pages.traineeWorkout, name: '11-trainee-workout' },
    { url: config.pages.traineeDiet, name: '12-trainee-diet' },
    { url: config.pages.traineeProgressUnified, name: '13-trainee-progress' },
    { url: config.pages.traineeLeaderboard, name: '14-trainee-leaderboard' },
    { url: config.pages.traineeChat, name: '15-trainee-chat' },
    { url: config.pages.traineeNotifications, name: '16-trainee-notifications' },
    { url: config.pages.traineeProfile, name: '17-trainee-profile' },
    { url: config.pages.traineeSubscription, name: '18-trainee-subscription' },
    { url: config.pages.traineeAi, name: '19-trainee-ai' },
    { url: config.pages.traineeMuscles, name: '20-trainee-muscles' },
    { url: config.pages.traineeProgressMuscles, name: '21-trainee-progress-muscles' },

    // Coach pages
    { url: config.pages.coachHome, name: '30-coach-home' },
    { url: config.pages.coachTrainees, name: '31-coach-trainees' },
    { url: config.pages.coachPlans, name: '32-coach-plans' },
    { url: config.pages.coachAssignPlan, name: '33-coach-assign-plan' },
    { url: config.pages.coachChat, name: '34-coach-chat' },
    { url: config.pages.coachProgress, name: '35-coach-progress' },
    { url: config.pages.coachProfile, name: '36-coach-profile' },
    { url: config.pages.coachExerciseLibrary, name: '37-coach-exercise-library' },

    // Owner pages
    { url: config.pages.ownerHome, name: '40-owner-home' },
    { url: config.pages.ownerPayments, name: '41-owner-payments' },
    { url: config.pages.ownerRefunds, name: '42-owner-refunds' },
    { url: config.pages.ownerCoaches, name: '43-owner-coaches' },
    { url: config.pages.ownerMuscles, name: '44-owner-muscles' },
    { url: config.pages.ownerExercises, name: '45-owner-exercises' },
    { url: config.pages.ownerCharts, name: '46-owner-charts' },
    { url: config.pages.ownerFinancial, name: '47-owner-financial' },
    { url: config.pages.ownerChat, name: '48-owner-chat' },
    { url: config.pages.ownerSettings, name: '49-owner-settings' },

    // Super Owner pages
    { url: config.pages.superOwnerHome, name: '50-super-owner-home' },
    { url: config.pages.superOwnerCharts, name: '51-super-owner-charts' },
    { url: config.pages.superOwnerPayments, name: '52-super-owner-payments' },

    // Other pages
    { url: config.pages.paymentVodafone, name: '60-payment-vodafone' },
    { url: config.pages.financeForm, name: '61-finance-form' },
    { url: config.pages.avatarUpload, name: '62-avatar-upload' },
    { url: config.pages.volunteerCoaches, name: '63-volunteer-coaches' },
  ];

  pagesToCapture.forEach(({ url, name }) => {
    test(`Capture screenshot: ${name}`, async ({ page }, testInfo) => {
      await page.setViewportSize(config.viewports.desktop);
      await page.goto(url, { timeout: config.timeouts.navigation, waitUntil: 'networkidle' });
      await page.waitForTimeout(1000);

      const screenshotPath = `test-results/screenshots/${name}.png`;
      await page.screenshot({ path: screenshotPath, fullPage: true });

      // Attach screenshot to test results
      await testInfo.attach(name, { path: screenshotPath, contentType: 'image/png' });
    });
  });

  // Desktop HD screenshots for key pages
  const keyPages = [
    { url: config.pages.traineeHome, name: 'hd-trainee-home' },
    { url: config.pages.traineeWorkout, name: 'hd-trainee-workout' },
    { url: config.pages.traineeDiet, name: 'hd-trainee-diet' },
    { url: config.pages.coachHome, name: 'hd-coach-home' },
    { url: config.pages.ownerHome, name: 'hd-owner-home' },
  ];

  keyPages.forEach(({ url, name }) => {
    test(`HD screenshot: ${name}`, async ({ page }, testInfo) => {
      await page.setViewportSize(config.viewports.desktopHD);
      await page.goto(url, { timeout: config.timeouts.navigation, waitUntil: 'networkidle' });
      await page.waitForTimeout(1000);

      const screenshotPath = `test-results/screenshots/${name}-hd.png`;
      await page.screenshot({ path: screenshotPath, fullPage: true });
      await testInfo.attach(name, { path: screenshotPath, contentType: 'image/png' });
    });
  });

  // Mobile screenshots for key pages
  const mobilePages = [
    { url: config.pages.traineeHome, name: 'mobile-trainee-home' },
    { url: config.pages.traineeWorkout, name: 'mobile-trainee-workout' },
    { url: config.pages.traineeDiet, name: 'mobile-trainee-diet' },
    { url: config.pages.traineeLeaderboard, name: 'mobile-trainee-leaderboard' },
    { url: config.pages.coachHome, name: 'mobile-coach-home' },
    { url: config.pages.ownerHome, name: 'mobile-owner-home' },
  ];

  mobilePages.forEach(({ url, name }) => {
    test(`Mobile screenshot: ${name}`, async ({ page }, testInfo) => {
      await page.setViewportSize(config.viewports.mobile);
      await page.goto(url, { timeout: config.timeouts.navigation, waitUntil: 'networkidle' });
      await page.waitForTimeout(1000);

      const screenshotPath = `test-results/screenshots/${name}-mobile.png`;
      await page.screenshot({ path: screenshotPath, fullPage: true });
      await testInfo.attach(name, { path: screenshotPath, contentType: 'image/png' });
    });
  });
});