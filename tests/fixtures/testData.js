/**
 * Test data factory for M3DL E2E tests.
 * Provides consistent test data across all test suites.
 */
const config = require('../config');

class TestDataFactory {
  static get validLogin() {
    return {
      trainee: { email: config.accounts.trainee.email, password: config.accounts.trainee.password },
      coach: { email: config.accounts.coach.email, password: config.accounts.coach.password },
      owner: { email: config.accounts.owner.email, password: config.accounts.owner.password },
      superOwner: { email: config.accounts.superOwner.email, password: config.accounts.superOwner.password },
    };
  }

  static get invalidLogin() {
    return {
      wrongPassword: { email: config.accounts.trainee.email, password: 'WrongPass123!' },
      nonexistent: { email: config.accounts.invalid.email, password: config.accounts.invalid.password },
      emptyEmail: { email: '', password: '123456' },
      emptyPassword: { email: config.accounts.trainee.email, password: '' },
      malformedEmail: { email: 'not-an-email', password: '123456' },
    };
  }

  static get registration() {
    return {
      trainee: {
        name: 'Test Trainee',
        email: `trainee.test.${Date.now()}@m3dl.com`,
        password: '123456',
        role: 'trainee',
        phone: '01000000000',
      },
      coach: {
        name: 'Test Coach',
        email: `coach.test.${Date.now()}@m3dl.com`,
        password: '123456',
        role: 'coach',
        phone: '01000000001',
        specialization: 'Fitness',
      },
    };
  }

  static get profileUpdates() {
    return {
      valid: { name: 'Updated Name', phone: '01111111111' },
      privacy: { is_public: false, show_on_leaderboard: false },
      reminders: { workout_reminder: true, diet_reminder: true, reminder_time: '08:00' },
      water: { water_intake_enabled: true, daily_water_goal: 3000 },
    };
  }

  static get skipReasons() {
    return ['not-hungry', 'ate-outside', 'not-available', 'health-reasons', 'other'];
  }

  static get rpeValues() {
    return [1, 2, 3, 4, 5, 6, 7, 8, 9, 10];
  }

  static get leaderboardCategories() {
    return ['overall', 'workout', 'diet', 'streak'];
  }

  static get leaderboardScopes() {
    return ['global', 'gym', 'coach'];
  }
}

module.exports = { TestDataFactory };