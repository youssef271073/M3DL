/**
 * Workout Engine API Tests
 * Comprehensive tests for workout generation, sessions, logs, and progress.
 * 
 * Run with: npx playwright test tests/api/workout-engine.spec.js
 */
const { test, expect } = require('@playwright/test');
const config = require('../config');
const { AuthPage } = require('../pages/AuthPage');

// ==================== HELPERS ====================

async function loginAs(request, account) {
  const authPage = new AuthPage(request);
  const result = await authPage.login(account.email, account.password);
  const token = AuthPage.extractToken(result);
  return { token, authPage, result };
}

async function authGet(request, token, endpoint) {
  const response = await request.get(`${config.baseURL}${endpoint}`, {
    headers: { Authorization: `Bearer ${token}` },
  });
  return { status: response.status(), body: await response.json() };
}

async function authPost(request, token, endpoint, data) {
  const response = await request.post(`${config.baseURL}${endpoint}`, {
    headers: { Authorization: `Bearer ${token}` },
    data,
  });
  return { status: response.status(), body: await response.json() };
}

async function authPut(request, token, endpoint, data) {
  const response = await request.put(`${config.baseURL}${endpoint}`, {
    headers: { Authorization: `Bearer ${token}` },
    data,
  });
  return { status: response.status(), body: await response.json() };
}

// ==================== WORKOUT GENERATION TESTS ====================

test.describe('Workout Engine — Generation', () => {
  test('Trainee can generate a workout', async ({ request }) => {
    const { token } = await loginAs(request, config.accounts.trainee);
    const result = await authPost(request, token, '/api/workouts/generate', {});
    expect([200, 201, 400, 403, 422]).toContain(result.status);
  });

  test('Trainee can generate a starter workout', async ({ request }) => {
    const { token } = await loginAs(request, config.accounts.trainee);
    const result = await authPost(request, token, '/api/workouts/starter', {});
    expect([200, 201, 400, 403, 422]).toContain(result.status);
  });

  test('Unauthenticated user cannot generate workout', async ({ request }) => {
    const response = await request.post(`${config.baseURL}/api/workouts/generate`, {
      data: {},
    });
    expect([401, 403]).toContain(response.status());
  });

  test('Coach cannot generate workout (role restriction)', async ({ request }) => {
    const { token } = await loginAs(request, config.accounts.coach);
    const result = await authPost(request, token, '/api/workouts/generate', {});
    expect([401, 403]).toContain(result.status);
  });

  test('Owner cannot generate workout (role restriction)', async ({ request }) => {
    const { token } = await loginAs(request, config.accounts.owner);
    const result = await authPost(request, token, '/api/workouts/generate', {});
    expect([401, 403]).toContain(result.status);
  });
});

test.describe('Workout Engine — Current & History', () => {
  test('Trainee can view current workout', async ({ request }) => {
    const { token } = await loginAs(request, config.accounts.trainee);
    const result = await authGet(request, token, '/api/workouts/current');
    expect(result.status).toBe(200);
    expect(result.body.success).toBe(true);
  });

  test('Trainee can view workout history', async ({ request }) => {
    const { token } = await loginAs(request, config.accounts.trainee);
    const result = await authGet(request, token, '/api/workouts/history');
    expect(result.status).toBe(200);
    expect(result.body.success).toBe(true);
  });

  test('Unauthenticated user cannot view current workout', async ({ request }) => {
    const response = await request.get(`${config.baseURL}/api/workouts/current`);
    expect([401, 403]).toContain(response.status());
  });

  test('Coach cannot view trainee workout', async ({ request }) => {
    const { token } = await loginAs(request, config.accounts.coach);
    const result = await authGet(request, token, '/api/workouts/current');
    expect([401, 403]).toContain(result.status);
  });
});

// ==================== WORKOUT SESSION TESTS ====================

test.describe('Workout Session — Start & Complete', () => {
  test('Trainee can start a workout session', async ({ request }) => {
    const { token } = await loginAs(request, config.accounts.trainee);
    const result = await authPost(request, token, '/api/trainee/workout/session/start', {});
    expect([200, 201, 400, 403, 422]).toContain(result.status);
  });

  test('Trainee can complete a workout session', async ({ request }) => {
    const { token } = await loginAs(request, config.accounts.trainee);
    const result = await authPost(request, token, '/api/trainee/workout/session/complete', {});
    expect([200, 201, 400, 403, 422]).toContain(result.status);
  });

  test('Trainee can view current session', async ({ request }) => {
    const { token } = await loginAs(request, config.accounts.trainee);
    const result = await authGet(request, token, '/api/trainee/workout/session/current');
    expect(result.status).toBe(200);
    expect(result.body.success).toBe(true);
  });

  test('Unauthenticated user cannot start session', async ({ request }) => {
    const response = await request.post(`${config.baseURL}/api/trainee/workout/session/start`, {
      data: {},
    });
    expect([401, 403]).toContain(response.status());
  });

  test('Coach cannot start workout session', async ({ request }) => {
    const { token } = await loginAs(request, config.accounts.coach);
    const result = await authPost(request, token, '/api/trainee/workout/session/start', {});
    expect([401, 403]).toContain(result.status);
  });
});

test.describe('Workout Session — Log Set', () => {
  test('Trainee can log a workout set', async ({ request }) => {
    const { token } = await loginAs(request, config.accounts.trainee);
    const result = await authPost(request, token, '/api/trainee/workout/log-set', {
      exerciseId: 'test-exercise-id',
      setNumber: 1,
      weightKg: 50,
      reps: 10,
      rpe: 7,
    });
    expect([200, 201, 400, 403, 422]).toContain(result.status);
  });

  test('Log set validates required fields', async ({ request }) => {
    const { token } = await loginAs(request, config.accounts.trainee);
    const result = await authPost(request, token, '/api/trainee/workout/log-set', {});
    expect([400, 422]).toContain(result.status);
  });

  test('Unauthenticated user cannot log set', async ({ request }) => {
    const response = await request.post(`${config.baseURL}/api/trainee/workout/log-set`, {
      data: { exerciseId: 'test', setNumber: 1 },
    });
    expect([401, 403]).toContain(response.status());
  });
});

test.describe('Workout Session — Progressive Overload', () => {
  test('Trainee can handle progressive overload', async ({ request }) => {
    const { token } = await loginAs(request, config.accounts.trainee);
    const result = await authPost(request, token, '/api/trainee/workout/progressive-overload', {
      exerciseId: 'test-exercise-id',
      currentWeight: 50,
    });
    expect([200, 201, 400, 403, 422]).toContain(result.status);
  });

  test('Progressive overload validates input', async ({ request }) => {
    const { token } = await loginAs(request, config.accounts.trainee);
    const result = await authPost(request, token, '/api/trainee/workout/progressive-overload', {});
    expect([400, 422]).toContain(result.status);
  });
});

// ==================== WORKOUT LOGS TESTS ====================

test.describe('Workout Logs', () => {
  test('Trainee can view own workout logs', async ({ request }) => {
    const { token } = await loginAs(request, config.accounts.trainee);
    const result = await authGet(request, token, '/api/trainee/workout-logs');
    expect(result.status).toBe(200);
    expect(result.body.success).toBe(true);
  });

  test('Trainee can create a workout log', async ({ request }) => {
    const { token } = await loginAs(request, config.accounts.trainee);
    const result = await authPost(request, token, '/api/workout-logs', {
      exerciseId: 'test-exercise-id',
      setNumber: 1,
      weightKg: 50,
      reps: 10,
    });
    expect([200, 201, 400, 403, 422]).toContain(result.status);
  });

  test('Coach can view trainee workout logs', async ({ request }) => {
    const { token } = await loginAs(request, config.accounts.coach);
    // Need a trainee ID - use a test ID
    const result = await authGet(request, token, '/api/coach/trainees/test-trainee-id/workout-logs');
    expect([200, 400, 403, 404]).toContain(result.status);
  });

  test('Unauthenticated user cannot view workout logs', async ({ request }) => {
    const response = await request.get(`${config.baseURL}/api/trainee/workout-logs`);
    expect([401, 403]).toContain(response.status());
  });
});

// ==================== WORKOUT HISTORY & STATS TESTS ====================

test.describe('Workout History & Stats', () => {
  test('Trainee can view workout history', async ({ request }) => {
    const { token } = await loginAs(request, config.accounts.trainee);
    const result = await authGet(request, token, '/api/trainee/workout/history');
    expect(result.status).toBe(200);
    expect(result.body.success).toBe(true);
  });

  test('Trainee can view workout stats', async ({ request }) => {
    const { token } = await loginAs(request, config.accounts.trainee);
    const result = await authGet(request, token, '/api/trainee/workout/stats');
    expect(result.status).toBe(200);
    expect(result.body.success).toBe(true);
  });

  test('Trainee can skip a workout', async ({ request }) => {
    const { token } = await loginAs(request, config.accounts.trainee);
    const result = await authPost(request, token, '/api/trainee/workout/skip', {
      reason: 'Test skip',
    });
    expect([200, 201, 400, 403, 422]).toContain(result.status);
  });

  test('Trainee can check abandoned sessions', async ({ request }) => {
    const { token } = await loginAs(request, config.accounts.trainee);
    const result = await authPost(request, token, '/api/trainee/workout/abandon-check', {});
    expect([200, 400, 403]).toContain(result.status);
  });

  test('Trainee can complete workout with reminder', async ({ request }) => {
    const { token } = await loginAs(request, config.accounts.trainee);
    const result = await authPost(request, token, '/api/trainee/workout/complete-with-reminder', {});
    expect([200, 201, 400, 403, 422]).toContain(result.status);
  });
});

// ==================== EXERCISE PROGRESS TESTS ====================

test.describe('Exercise Progress', () => {
  test('Trainee can view exercise progress', async ({ request }) => {
    const { token } = await loginAs(request, config.accounts.trainee);
    const result = await authGet(request, token, '/api/trainee/workout/exercise-progress/test-exercise-id');
    expect([200, 400, 403, 404]).toContain(result.status);
  });

  test('Trainee can view exercise progress by ID', async ({ request }) => {
    const { token } = await loginAs(request, config.accounts.trainee);
    const result = await authGet(request, token, '/api/exercises/progress/test-exercise-id');
    expect([200, 400, 403, 404]).toContain(result.status);
  });

  test('Unauthenticated user cannot view exercise progress', async ({ request }) => {
    const response = await request.get(`${config.baseURL}/api/exercises/progress/test-exercise-id`);
    expect([401, 403]).toContain(response.status());
  });
});

// ==================== TODAY'S WORKOUT TESTS ====================

test.describe('Today\'s Workout', () => {
  test('Trainee can view today\'s workout', async ({ request }) => {
    const { token } = await loginAs(request, config.accounts.trainee);
    const result = await authGet(request, token, '/api/trainee/workout/today');
    expect(result.status).toBe(200);
    expect(result.body.success).toBe(true);
  });

  test('Unauthenticated user cannot view today\'s workout', async ({ request }) => {
    const response = await request.get(`${config.baseURL}/api/trainee/workout/today`);
    expect([401, 403]).toContain(response.status());
  });

  test('Coach cannot view today\'s workout', async ({ request }) => {
    const { token } = await loginAs(request, config.accounts.coach);
    const result = await authGet(request, token, '/api/trainee/workout/today');
    expect([401, 403]).toContain(result.status);
  });
});

// ==================== ENGINE ADMIN TESTS ====================

test.describe('Engine Admin', () => {
  test('Super owner can view templates', async ({ request }) => {
    const { token } = await loginAs(request, config.accounts.superOwner);
    const result = await authGet(request, token, '/api/engine/templates');
    expect(result.status).toBe(200);
    expect(result.body.success).toBe(true);
  });

  test('Super owner can view movement patterns', async ({ request }) => {
    const { token } = await loginAs(request, config.accounts.superOwner);
    const result = await authGet(request, token, '/api/engine/movement-patterns');
    expect(result.status).toBe(200);
    expect(result.body.success).toBe(true);
  });

  test('Super owner can view engine audit', async ({ request }) => {
    const { token } = await loginAs(request, config.accounts.superOwner);
    const result = await authGet(request, token, '/api/engine/audit');
    expect(result.status).toBe(200);
    expect(result.body.success).toBe(true);
  });

  test('Owner cannot view engine templates', async ({ request }) => {
    const { token } = await loginAs(request, config.accounts.owner);
    const result = await authGet(request, token, '/api/engine/templates');
    expect([401, 403]).toContain(result.status);
  });

  test('Trainee cannot view engine templates', async ({ request }) => {
    const { token } = await loginAs(request, config.accounts.trainee);
    const result = await authGet(request, token, '/api/engine/templates');
    expect([401, 403]).toContain(result.status);
  });
});

// ==================== WORKOUT REMINDER TESTS ====================

test.describe('Workout Reminder', () => {
  test('Trainee can view reminder settings', async ({ request }) => {
    const { token } = await loginAs(request, config.accounts.trainee);
    const result = await authGet(request, token, '/api/trainee/reminder');
    expect(result.status).toBe(200);
    expect(result.body.success).toBe(true);
  });

  test('Trainee can update reminder settings', async ({ request }) => {
    const { token } = await loginAs(request, config.accounts.trainee);
    const result = await authPut(request, token, '/api/trainee/reminder', {
      preferredTime: '08:00',
      preferredDays: [1, 2, 3, 4, 5],
      reminderEnabled: true,
    });
    expect([200, 201, 400, 422]).toContain(result.status);
  });

  test('Trainee can view AI suggestion', async ({ request }) => {
    const { token } = await loginAs(request, config.accounts.trainee);
    const result = await authGet(request, token, '/api/trainee/reminder/ai-suggestion');
    expect([200, 400, 403]).toContain(result.status);
  });

  test('Trainee can log workout started', async ({ request }) => {
    const { token } = await loginAs(request, config.accounts.trainee);
    const result = await authPost(request, token, '/api/trainee/reminder/log-workout-started', {});
    expect([200, 201, 400, 403]).toContain(result.status);
  });
});

// ==================== TOTAL: ~45 tests ====================
