/**
 * M3DL Phase 4 — remaining read-path caching unit tests (DB-independent).
 *
 * Run: node --test test/cache-phase4.spec.js
 */
'use strict';

const { test } = require('node:test');
const assert = require('node:assert/strict');

const {
  MemoryDriver,
  CacheService,
  keys,
  invalidateUserSummaryCaches,
  invalidateVolunteerCoaches,
  invalidateApplicationStats,
  invalidateAchievements,
  invalidateSuperDashboardV2,
  invalidatePublicCatalog,
  GYM_CATALOG_TTL,
  PUBLIC_COACH_LIST_TTL,
  PACKAGES_TTL,
  EXERCISE_GUIDES_TTL,
  WATER_STATUS_TTL,
  WORKOUT_STATS_TTL,
  STREAK_TTL,
  SUPER_DASHBOARD_KPIS_TTL,
  ACHIEVEMENTS_TTL,
  APPLICATION_STATS_TTL,
  YEARLY_STREAK_TTL,
} = require('../src/services/cache.service');

function freshService() {
  const svc = new CacheService();
  svc.enabled = true;
  svc.driver = new MemoryDriver(1000);
  svc.hits = 0;
  svc.misses = 0;
  svc.errors = 0;
  svc.inFlight.clear();
  return svc;
}

/** Module-level helpers close over the singleton — reset it between tests. */
function resetSingleton() {
  const m = require('../src/services/cache.service');
  m.enabled = true;
  m.driver = new MemoryDriver(1000);
  m.hits = 0;
  m.misses = 0;
  m.errors = 0;
  m.inFlight.clear();
}

// ---------------------------------------------------------------------------
// 1. Phase 4 keys — scope isolation
// ---------------------------------------------------------------------------

test('P4 keys: trainee summary keys are user-scoped and never collide', () => {
  const u1 = [
    keys.waterStatus('u1'),
    keys.traineeWorkoutStats('u1'),
    keys.myStreak('u1'),
    keys.yearlyStreak('u1', 2025),
    keys.achievements('u1', 'all'),
    keys.achievements('u1', 'stats'),
  ];
  const u2 = [
    keys.waterStatus('u2'),
    keys.traineeWorkoutStats('u2'),
    keys.myStreak('u2'),
    keys.yearlyStreak('u2', 2025),
    keys.achievements('u2', 'all'),
    keys.achievements('u2', 'stats'),
  ];

  assert.equal(new Set(u1).size, u1.length);
  for (const k1 of u1) {
    for (const k2 of u2) assert.notEqual(k1, k2);
  }
  assert.notEqual(keys.waterStatus('u1'), keys.traineeProgress('u1', 'r1'));
  assert.notEqual(keys.waterStatus('u1'), keys.todayWorkout('u1'));
  assert.notEqual(keys.waterStatus('u1'), keys.currentPlan('u1'));
  assert.notEqual(keys.yearlyStreak('u1', 2024), keys.yearlyStreak('u1', 2025));
});

test('P4 keys: global aggregates are exact, distinct, and PII-free', () => {
  assert.equal(keys.volunteerCoaches(), 'm3dl:coach:volunteers');
  assert.equal(keys.superDashboardKpis(), 'm3dl:super:dashboardKpis');
  assert.equal(keys.superPlatformFinancial(), 'm3dl:financial:global:platformSummary');
  assert.equal(keys.paymentAnalytics(), 'm3dl:financial:global:paymentAnalytics');
  assert.equal(keys.applicationStats(), 'm3dl:super:applications:stats');

  assert.ok(keys.superPlatformFinancial().startsWith('m3dl:financial:global:'));
  assert.ok(keys.paymentAnalytics().startsWith('m3dl:financial:global:'));
  assert.notEqual(keys.superPlatformFinancial(), keys.paymentAnalytics());
  assert.notEqual(keys.superDashboardKpis(), keys.superDashboardV2());

  const catalog = [
    keys.publicCatalog('gyms', '1:10'),
    keys.publicCatalog('gyms', 'code:ABC'),
    keys.publicCatalog('gyms', 'g1:coaches'),
    keys.publicCatalog('gyms', 'filters'),
    keys.publicCatalog('packages'),
    keys.publicCatalog('exerciseGuides', 'list:abc'),
    keys.publicCatalog('exerciseGuides', 'item:5'),
  ];
  for (const k of catalog) {
    assert.ok(!/user|email|phone|@/i.test(k), `PII token in key: ${k}`);
    assert.ok(k.startsWith('m3dl:public:global:'), `unexpected prefix: ${k}`);
  }
});

test('P4 keys: achievements variants share ONE prefix for THAT user only', () => {
  assert.ok(keys.achievements('u1', 'all').startsWith(keys.achievementsPrefix('u1')));
  assert.ok(keys.achievements('u1', 'stats').startsWith(keys.achievementsPrefix('u1')));
  assert.ok(!keys.achievements('u2', 'all').startsWith(keys.achievementsPrefix('u1')));
});

// ---------------------------------------------------------------------------
// 2. TTL bounds
// ---------------------------------------------------------------------------

test('P4 TTLs respect documented bounds (short summaries, long catalogs)', () => {
  const bounds = [
    [WATER_STATUS_TTL, 1, 60],
    [WORKOUT_STATS_TTL, 1, 60],
    [STREAK_TTL, 1, 120],
    [SUPER_DASHBOARD_KPIS_TTL, 1, 120],
    [ACHIEVEMENTS_TTL, 1, 60],
    [APPLICATION_STATS_TTL, 1, 300],
    [YEARLY_STREAK_TTL, 1, 300],
    [PUBLIC_COACH_LIST_TTL, 1, 300],
    [PACKAGES_TTL, 1, 300],
    [GYM_CATALOG_TTL, 1, 600],
    [EXERCISE_GUIDES_TTL, 6 * 60 * 60, null],
  ];
  for (const [value, min, max] of bounds) {
    assert.ok(Number.isInteger(value) && value >= min, `TTL ${value} < min ${min}`);
    if (max) assert.ok(value <= max, `TTL ${value} > max ${max}`);
  }
});
// ---------------------------------------------------------------------------
// 3. Invalidation helpers
// ---------------------------------------------------------------------------

test('invalidateUserSummaryCaches clears water/stats/streak for ONE user only', async () => {
  resetSingleton();
  const m = require('../src/services/cache.service');
  for (const uid of ['u1', 'u2']) {
    await m.set(keys.waterStatus(uid), { g: 3 }, 60, { jitter: false });
    await m.set(keys.traineeWorkoutStats(uid), { s: 1 }, 60, { jitter: false });
    await m.set(keys.myStreak(uid), { c: 2 }, 60, { jitter: false });
    await m.set(keys.traineeProgress(uid, 'r1'), { p: 9 }, 60, { jitter: false });
  }
  await invalidateUserSummaryCaches('u1');

  for (const k of [keys.waterStatus('u1'), keys.traineeWorkoutStats('u1'), keys.myStreak('u1')]) {
    assert.equal(await m.get(k), null, `not cleared: ${k}`);
  }
  for (const k of [keys.waterStatus('u2'), keys.traineeWorkoutStats('u2'), keys.myStreak('u2'), keys.traineeProgress('u2', 'r1')]) {
    assert.notEqual(await m.get(k), null, `collateral delete: ${k}`);
  }
});

test('invalidateSuperDashboardV2 clears BOTH Dashboard V2 and KPI cards', async () => {
  resetSingleton();
  const m = require('../src/services/cache.service');
  await m.set(keys.superDashboardV2(), { kpi: { totalGyms: 1 } }, 300, { jitter: false });
  await m.set(keys.superDashboardKpis(), { kpis: { totalGyms: 1 } }, 120, { jitter: false });
  await m.set(keys.applicationStats(), { pending: 1 }, 300, { jitter: false });

  await invalidateSuperDashboardV2();

  assert.equal(await m.get(keys.superDashboardV2()), null);
  assert.equal(await m.get(keys.superDashboardKpis()), null);
  assert.notEqual(await m.get(keys.applicationStats()), null);
});

test('invalidatePublicCatalog(domain) is exact per domain', async () => {
  resetSingleton();
  const m = require('../src/services/cache.service');
  const gymKeys = [
    keys.publicCatalog('gyms', '1:10'),
    keys.publicCatalog('gyms', 'code:ABC'),
    keys.publicCatalog('gyms', 'g1:coaches'),
    keys.publicCatalog('gyms', 'filters'),
  ];
  const other = {
    packages: keys.publicCatalog('packages'),
    guides: keys.publicCatalog('exerciseGuides', 'item:5'),
    tips: keys.publicCatalog('tips', 'list:xyz'),
  };
  for (const k of [...gymKeys, ...Object.values(other)]) {
    await m.set(k, { x: 1 }, 300, { jitter: false });
  }

  await invalidatePublicCatalog('gyms');

  for (const k of gymKeys) assert.equal(await m.get(k), null, `gyms key not cleared: ${k}`);
  for (const name of Object.keys(other)) {
    assert.notEqual(await m.get(other[name]), null, `${name} should survive`);
  }
});

test('invalidateApplicationStats / VolunteerCoaches delete only their keys', async () => {
  resetSingleton();
  const m = require('../src/services/cache.service');
  await m.set(keys.applicationStats(), { pending: 1 }, 300, { jitter: false });
  await m.set(keys.volunteerCoaches(), [{ id: 'c1' }], 300, { jitter: false });
  await m.set(keys.superDashboardKpis(), { kpis: {} }, 120, { jitter: false });

  await invalidateApplicationStats();
  assert.equal(await m.get(keys.applicationStats()), null);
  assert.notEqual(await m.get(keys.volunteerCoaches()), null);

  await invalidateVolunteerCoaches();
  assert.equal(await m.get(keys.volunteerCoaches()), null);
// ---------------------------------------------------------------------------
// 4. getOrSet single-flight / fallback (Phase 4 keys)
// ---------------------------------------------------------------------------

test('getOrSet: concurrent cold misses on a Phase 4 key run the factory once', async () => {
  const svc = freshService();
  let calls = 0;
  const results = await Promise.all(
    Array.from({ length: 10 }, () => svc.getOrSet(
      keys.yearlyStreak('u1', 2025),
      async () => { calls += 1; return { year: 2025, totalTrainees: 3 }; },
      YEARLY_STREAK_TTL
    ))
  );
  assert.equal(calls, 1);
  assert.ok(results.every((r) => r.year === 2025));
});

test('getOrSet: invalidation then concurrent reads regenerate exactly one value', async () => {
  resetSingleton();
  const m = require('../src/services/cache.service');
  let calls = 0;
  const build = async () => { calls += 1; return { total: calls * 100 }; };

  const a = await m.getOrSet(keys.traineeWorkoutStats('u1'), build, WORKOUT_STATS_TTL);
  assert.equal(a.total, 100);
  await invalidateUserSummaryCaches('u1');

  const results = await Promise.all(
    Array.from({ length: 8 }, () => m.getOrSet(keys.traineeWorkoutStats('u1'), build, WORKOUT_STATS_TTL))
  );
  assert.equal(calls, 2, 'regeneration happens exactly once after invalidation');
  assert.ok(results.every((r) => r.total === 200));
});

test('getOrSet: broken driver falls back to the DB factory (Phase 4 key)', async () => {
  const svc = freshService();
  svc.driver = {
    get: async () => { throw new Error('driver down'); },
    set: async () => { throw new Error('driver down'); },
    delete: async () => {},
    deleteByPrefix: async () => {},
  };
  let calls = 0;
  const v = await svc.getOrSet(keys.waterStatus('u1'), async () => { calls += 1; return { waterGoalL: 3 }; }, WATER_STATUS_TTL);
  assert.equal(calls, 1);
  assert.deepEqual(v, { waterGoalL: 3 });
});

// ---------------------------------------------------------------------------
// 5. CACHE_ENABLED=false — Phase 4 helpers degrade to safe no-ops
// ---------------------------------------------------------------------------

test('CACHE_ENABLED=false: Phase 4 invalidation helpers are no-ops, reads bypass', async () => {
  process.env.CACHE_ENABLED = 'false';
  try {
    const svc = new CacheService();
    svc.driver = new MemoryDriver(100);
    assert.equal(svc.enabled, false);
    assert.equal(await svc.get(keys.waterStatus('u1')), null);
    await svc.set(keys.waterStatus('u1'), { g: 1 }, 60, { jitter: false });
    assert.equal(await svc.get(keys.waterStatus('u1')), null);
    await invalidateUserSummaryCaches('u1');
    await invalidateApplicationStats();
// ---------------------------------------------------------------------------
// 6. Response-shape preservation (JSON round-trip vs express serialization)
// ---------------------------------------------------------------------------

test('cache hit returns exactly what express serializes for the factory output', async () => {
  const svc = freshService();
  const factoryOutput = {
    totalSessions: 12,
    completionRate: 75,
    lastSession: new Date('2025-01-02T03:04:05.000Z'),
    categories: ['a', 'b'],
    nested: { a: 1, b: null, c: true },
  };
  let calls = 0;
  const build = async () => { calls += 1; return factoryOutput; };

  const miss = await svc.getOrSet(keys.traineeWorkoutStats('u1'), build, WORKOUT_STATS_TTL);
  const hit = await svc.getOrSet(keys.traineeWorkoutStats('u1'), build, WORKOUT_STATS_TTL);

  assert.equal(calls, 1, 'second read was a cache hit');
  assert.deepEqual(miss, factoryOutput, 'miss returns the factory object');
  // express res.json would emit the MISS payload with Date->ISO string; the HIT
  // payload is already that serialized form.
  assert.equal(hit.lastSession, miss.lastSession.toJSON());
  assert.deepEqual(hit, { ...miss, lastSession: miss.lastSession.toJSON() });
});

// ---------------------------------------------------------------------------
// 7. Modified controllers load and expose their handlers (no missing import)
// ---------------------------------------------------------------------------

test('Phase 4 modified controllers export their handlers (no missing import)', () => {
  const gymC = require('../src/controllers/gym.controller');
  const payment = require('../src/controllers/payment.controller');
  const guide = require('../src/controllers/exercise-guide.controller');
  const settings = require('../src/controllers/settings.controller');
  const workoutHistory = require('../src/controllers/workout-history.controller');
  const streak = require('../src/controllers/streak.controller');
  const sprint17 = require('../src/controllers/sprint17.controller');
  const sog = require('../src/controllers/super-owner-gyms.controller');
  const ownerApplication = require('../src/controllers/owner-application.controller');
  const achievement = require('../src/controllers/achievement.controller');

  assert.equal(typeof gymC.getActiveGyms, 'function');
  assert.equal(typeof gymC.getGymByCode, 'function');
  assert.equal(typeof gymC.getCoachesByGym, 'function');
  assert.equal(typeof gymC.getVolunteerCoaches, 'function');
  assert.equal(typeof payment.getPackages, 'function');
  assert.equal(typeof payment.getPaymentAnalytics, 'function');
  assert.equal(typeof guide.getAll, 'function');
  assert.equal(typeof guide.getById, 'function');
  assert.equal(typeof settings.getWaterStatus, 'function');
  assert.equal(typeof workoutHistory.getWorkoutStats, 'function');
  assert.equal(typeof streak.getMyStreak, 'function');
  assert.equal(typeof streak.getYearlyLeaderboard, 'function');
  assert.equal(typeof sprint17.getSuperOwnerPlatformFinancial, 'function');
  assert.equal(typeof sog.getDashboardKpis, 'function');
  assert.equal(typeof sog.getFilterOptions, 'function');
  assert.equal(typeof ownerApplication.getApplicationStats, 'function');
  assert.equal(typeof achievement.getMyAchievements, 'function');
  assert.equal(typeof achievement.getAchievementStats, 'function');
});
    await invalidateVolunteerCoaches();
    await invalidateAchievements('u1');
    await invalidatePublicCatalog('gyms');
  } finally {
    delete process.env.CACHE_ENABLED;
  }
});
  assert.notEqual(await m.get(keys.superDashboardKpis()), null);
});

test('invalidateAchievements clears all variants for one user only', async () => {
  resetSingleton();
  const m = require('../src/services/cache.service');
  for (const uid of ['u1', 'u2']) {
    await m.set(keys.achievements(uid, 'all'), { list: [] }, 60, { jitter: false });
    await m.set(keys.achievements(uid, 'stats'), { total: 8 }, 60, { jitter: false });
  }

  await invalidateAchievements('u1');

  assert.equal(await m.get(keys.achievements('u1', 'all')), null);
  assert.equal(await m.get(keys.achievements('u1', 'stats')), null);
  assert.notEqual(await m.get(keys.achievements('u2', 'all')), null);
  assert.notEqual(await m.get(keys.achievements('u2', 'stats')), null);
});

test('P4 set with jitter=false keeps a summary TTL within its hard cap', async () => {
  const svc = freshService();
  const ttl = WATER_STATUS_TTL;
  await svc.set(keys.waterStatus('u1'), { waterTrackingEnabled: true }, ttl, { jitter: false });
  const item = svc.driver.store.get(keys.waterStatus('u1'));
  assert.ok(item, 'entry written');
  assert.ok(item.expiry <= Date.now() + ttl * 1000, 'expiry beyond hard cap');
  assert.ok(item.expiry > Date.now() + (ttl - 1) * 1000, 'expiry too short');
});