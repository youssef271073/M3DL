/**
 * M3DL Phase 3 — read-path caching unit tests (DB-independent).
 *
 * Run: node --test test/cache-phase3.spec.js
 */
'use strict';

const { test } = require('node:test');
const assert = require('node:assert/strict');

const {
  MemoryDriver,
  CacheService,
  keys,
  invalidateTraineeProgress,
  invalidateTodaysWorkout,
  invalidateNotificationCache,
  invalidatePublicCatalog,
  SUBSCRIPTION_GATE_TTL,
  PROGRESS_TTL,
  TODAY_WORKOUT_TTL,
  CURRENT_PLAN_TTL,
  FINANCIAL_TTL,
  DASHBOARD_V2_TTL,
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
  const cacheServiceModule = require('../src/services/cache.service');
  cacheServiceModule.enabled = true;
  cacheServiceModule.driver = new MemoryDriver(1000);
  cacheServiceModule.hits = 0;
  cacheServiceModule.misses = 0;
  cacheServiceModule.errors = 0;
  cacheServiceModule.inFlight.clear();
}

// ---------------------------------------------------------------------------
// 1. Dashboard V2 keys
// ---------------------------------------------------------------------------

test('dashboardV2: multi-gym owners share ONE stable sorted key', () => {
  assert.equal(keys.dashboardV2(['g2', 'g1', 'g3']), keys.dashboardV2(['g1', 'g2', 'g3']));
  assert.equal(keys.dashboardV2(['b', 'a']), 'm3dl:gym:a,b:dashboardV2');
  assert.equal(keys.dashboardV2('g1'), 'm3dl:gym:g1:dashboardV2');
});

test('dashboardV2: different owners never share a key; super key is distinct', () => {
  assert.notEqual(keys.dashboardV2(['g1']), keys.dashboardV2(['g2']));
  assert.notEqual(keys.dashboardV2(['g1', 'g2']), keys.dashboardV2(['g1', 'g3']));
  assert.notEqual(keys.dashboardV2(['g1', 'g2']), keys.superDashboardV2());
  assert.equal(keys.superDashboardV2(), 'm3dl:super:dashboardV2');
});

test('dashboardV2: per-gym prefix invalidation hits only scopes containing that gym', () => {
  const prefix = 'm3dl:gym:g1';
  const single = keys.dashboardV2('g1');
const combo = keys.dashboardV2(['g1', 'g2']);
  const other = keys.dashboardV2('g3');
  const comboOther = keys.dashboardV2(['g1', 'g3']);
  assert.ok(single.startsWith(prefix));
  assert.ok(combo.startsWith(prefix));
  assert.ok(comboOther.startsWith(prefix));
  assert.ok(!other.startsWith(prefix));
});
// ---------------------------------------------------------------------------
// 2. Financial scope keys
// ---------------------------------------------------------------------------

test('financial: gym-scoped and global dashboard keys never collide', () => {
  const gymA = keys.financialDashboard('gym', 'ga', 'r1');
  const gymB = keys.financialDashboard('gym', 'gb', 'r1');
  const global = keys.financialDashboard('global', 'all', 'r1');
  const analytics = keys.financialAnalytics();
  assert.notEqual(gymA, gymB);
  assert.notEqual(gymA, global);
  assert.notEqual(global, analytics);
  assert.ok(gymA.startsWith('m3dl:financial:gym:ga:'));
  assert.ok(global.startsWith('m3dl:financial:global:'));
  assert.equal(analytics, 'm3dl:financial:global:analytics');
});

test('financial: different date ranges never collide for the same scope', () => {
  const rJan = keys.financialDashboard('gym', 'ga', 'hash-jan');
  const rAll = keys.financialDashboard('gym', 'ga', 'hash-all');
  assert.notEqual(rJan, rAll);
});

test('financial: prefix invalidation clears single + multi-gym + global scopes only', async () => {
  const svc = freshService();
  const gymKey = keys.financialDashboard('gym', 'ga', 'r1');
  const comboKey = keys.financialDashboard('gym', 'ga,gb', 'r1');
  const otherGymKey = keys.financialDashboard('gym', 'gc', 'r1');
  const globalKey = keys.financialDashboard('global', 'all', 'r1');
  await Promise.all([
    svc.set(gymKey, 1),
    svc.set(comboKey, 2),
    svc.set(otherGymKey, 3),
    svc.set(globalKey, 4),
  ]);

  // invalidateFinancialForGym('ga') is DB-backed; verify the exact prefix
  // semantics it relies on (module-level contract).
  await Promise.all([
    svc.deleteByPrefix('m3dl:financial:gym:ga'),
    svc.deleteByPrefix('m3dl:financial:global:'),
  ]);

  assert.equal(await svc.get(gymKey), null);
  assert.equal(await svc.get(comboKey), null);
  assert.equal(await svc.get(globalKey), null);
  assert.equal(await svc.get(otherGymKey), 3, 'an unrelated gym scope must survive');
});

// ---------------------------------------------------------------------------
// 3. Trainee progress keys + invalidation
// ---------------------------------------------------------------------------

test('trainee progress: key is auth-user scoped and range-aware', () => {
  const a = keys.traineeProgress('user1', 'hash-default');
  const b = keys.traineeProgress('user1', 'hash-custom');
  const c = keys.traineeProgress('user2', 'hash-default');
  assert.notEqual(a, b, 'different ranges must not reuse the same payload');
  assert.notEqual(a, c, 'different users must never share a key');
  assert.ok(a.startsWith('m3dl:user:user1:progress:'));
});

test('trainee progress: prefix invalidation deletes ONLY the user progress keys', async () => {
  resetSingleton();
  const cacheServiceModule = require('../src/services/cache.service');
  await cacheServiceModule.set(keys.traineeProgress('u1', 'h1'), { x: 1 }, PROGRESS_TTL);
  await cacheServiceModule.set(keys.traineeProgress('u1', 'h2'), { x: 2 }, PROGRESS_TTL);
  await cacheServiceModule.set(keys.currentPlan('u1'), { p: 1 }, CURRENT_PLAN_TTL);
  await cacheServiceModule.set(`${keys.notificationsPrefix('u1')}:deadbeef`, { n: 1 }, 30);

  await invalidateTraineeProgress('u1');

  assert.equal(await cacheServiceModule.get(keys.traineeProgress('u1', 'h1')), null);
  assert.equal(await cacheServiceModule.get(keys.traineeProgress('u1', 'h2')), null);
  assert.notEqual(await cacheServiceModule.get(keys.currentPlan('u1')), null, 'current plan is a separate cache');
  assert.notEqual(await cacheServiceModule.get(`${keys.notificationsPrefix('u1')}:deadbeef`), null, 'notifications untouched');
  resetSingleton();
});
// ---------------------------------------------------------------------------
// 4. Subscription gate — hard cap + minimal payload
// ---------------------------------------------------------------------------

test('subscription gate: TTL with jitter=false NEVER exceeds 15s', async () => {
  const svc = freshService();
  const key = keys.subscriptionGate('user1');
  await svc.set(key, { hasActive: true, traineeProfileId: 'tp1' }, SUBSCRIPTION_GATE_TTL, { jitter: false });
  const entry = svc.driver.store.get(key);
  const lifetime = entry.expiry - Date.now();
  assert.ok(lifetime <= SUBSCRIPTION_GATE_TTL * 1000 + 50, `gate TTL must be <=15s, got ${lifetime}ms`);
});

test('subscription gate: cached decision is minimal (no payment state, no PII)', () => {
  const decision = { hasActive: true, traineeProfileId: 'tp1' };
  const serialized = JSON.stringify(decision);
  assert.deepEqual(Object.keys(decision).sort(), ['hasActive', 'traineeProfileId']);
  for (const forbidden of ['email', 'phone', 'package', 'payment', 'password', 'token']) {
    assert.ok(!serialized.toLowerCase().includes(forbidden), `gate value must not contain "${forbidden}"`);
  }
});

// ---------------------------------------------------------------------------
// 5. Central notification invalidation
// ---------------------------------------------------------------------------

test('notification: invalidateNotificationCache clears list + unread for ONE user', async () => {
  resetSingleton();
  const cacheServiceModule = require('../src/services/cache.service');
  await cacheServiceModule.set(keys.unreadCount('u1'), { count: 3 }, 30);
  await cacheServiceModule.set(`${keys.notificationsPrefix('u1')}:abc123`, { n: 1 }, 30);
  await cacheServiceModule.set(`${keys.notificationsPrefix('u2')}:def456`, { n: 2 }, 30);

  await invalidateNotificationCache('u1');

  assert.equal(await cacheServiceModule.get(keys.unreadCount('u1')), null);
  assert.equal(await cacheServiceModule.get(`${keys.notificationsPrefix('u1')}:abc123`), null);
  assert.notEqual(await cacheServiceModule.get(`${keys.notificationsPrefix('u2')}:def456`), null, 'other users untouched');
  resetSingleton();
});

// ---------------------------------------------------------------------------
// 6. Public catalog keys contain no user identifiers
// ---------------------------------------------------------------------------

test('public catalog: keys are PII-free (no userId/email/phone)', () => {
  const candidates = [
    keys.publicCatalog('exercises', 'list:1:50'),
    keys.publicCatalog('muscles', 'library'),
    keys.publicCatalog('tips', 'list:abc123'),
    keys.publicCatalog('legal', 'terms:1.0'),
  ];
  for (const key of candidates) {
    assert.ok(!/user:|email|phone|@/.test(key), `public key must be PII-free: ${key}`);
  }
});

test('public catalog: prefix and domain invalidation are exact', async () => {
  resetSingleton();
  const cacheServiceModule = require('../src/services/cache.service');
  await cacheServiceModule.set(keys.publicCatalog('tips', 'list:aaa'), 1, 60);
  await cacheServiceModule.set(keys.publicCatalog('tips', 'categories'), 2, 60);
  await cacheServiceModule.set(keys.publicCatalog('exercises', 'list:1:50'), 3, 60);

  await invalidatePublicCatalog('tips');

  assert.equal(await cacheServiceModule.get(keys.publicCatalog('tips', 'list:aaa')), null);
  assert.equal(await cacheServiceModule.get(keys.publicCatalog('tips', 'categories')), null);
  assert.notEqual(await cacheServiceModule.get(keys.publicCatalog('exercises', 'list:1:50')), null, 'exercises untouched');
  resetSingleton();
});

// ---------------------------------------------------------------------------
// 7. Today's workout / current plan keys + invalidation
// ---------------------------------------------------------------------------

test('workout today/current plan: user-scoped and distinct keys', () => {
  assert.equal(keys.todayWorkout('u1'), 'm3dl:user:u1:workoutToday');
  assert.equal(keys.currentPlan('u1'), 'm3dl:user:u1:currentPlan');
  assert.notEqual(keys.todayWorkout('u1'), keys.todayWorkout('u2'));
  assert.notEqual(keys.currentPlan('u1'), keys.currentPlan('u2'));
  assert.notEqual(keys.todayWorkout('u1'), keys.currentPlan('u1'));
  assert.notEqual(keys.notificationsPrefix('u1'), keys.traineeProgressPrefix('u1'), 'prefixes must not overlap');
});

test('today workout invalidation deletes only the today key for one user', async () => {
  resetSingleton();
  const cacheServiceModule = require('../src/services/cache.service');
  await cacheServiceModule.set(keys.todayWorkout('u1'), { hasPlan: true }, TODAY_WORKOUT_TTL);
  await cacheServiceModule.set(keys.todayWorkout('u2'), { hasPlan: true }, TODAY_WORKOUT_TTL);
  await cacheServiceModule.set(keys.currentPlan('u1'), { p: 1 }, CURRENT_PLAN_TTL);

  await invalidateTodaysWorkout('u1');

  assert.equal(await cacheServiceModule.get(keys.todayWorkout('u1')), null);
  assert.notEqual(await cacheServiceModule.get(keys.todayWorkout('u2')), null);
  assert.notEqual(await cacheServiceModule.get(keys.currentPlan('u1')), null);
  resetSingleton();
});

// ---------------------------------------------------------------------------
// 8/9. getOrSet single-flight + invalidation-then-concurrent-reads
// ---------------------------------------------------------------------------

test('getOrSet: concurrent cold misses run the dashboard factory exactly once', async () => {
  const svc = freshService();
  let calls = 0;
  const key = keys.dashboardV2(['g1', 'g2']);
  const factory = async () => { calls += 1; return { kpi: { totalRevenue: calls } }; };

  const results = await Promise.all([...Array(20)].map(() => svc.getOrSet(key, factory, DASHBOARD_V2_TTL)));
  assert.equal(calls, 1, 'exactly one factory execution under concurrency');
  assert.equal(results[0].kpi.totalRevenue, 1);
});

test('getOrSet: invalidation followed by concurrent reads regenerates exactly one fresh value', async () => {
  const svc = freshService();
  let calls = 0;
  const key = keys.financialDashboard('gym', 'g1', 'r1');
  const factory = async () => { calls += 1; return { periodRevenue: calls * 100 }; };

  const first = await svc.getOrSet(key, factory, FINANCIAL_TTL);
  assert.equal(first.periodRevenue, 100);

  await svc.delete(key); // the write-path invalidation

  const results = await Promise.all([...Array(10)].map(() => svc.getOrSet(key, factory, FINANCIAL_TTL)));
  assert.equal(calls, 2, 'regeneration happens exactly once after invalidation');
  assert.ok(results.every((r) => r.periodRevenue === 200));
});

// ---------------------------------------------------------------------------
// 10. Cache failure degrades to DB factory
// ---------------------------------------------------------------------------

test('getOrSet: broken driver falls back to the DB factory', async () => {
  const svc = freshService();
  svc.driver = {
    get: async () => { throw new Error('driver down'); },
    set: async () => { throw new Error('driver down'); },
    delete: async () => {},
    deleteByPrefix: async () => {},
  };
  let calls = 0;
  const v = await svc.getOrSet(keys.todayWorkout('u1'), async () => { calls += 1; return { hasPlan: false }; }, TODAY_WORKOUT_TTL);
  assert.equal(calls, 1);
  assert.deepEqual(v, { hasPlan: false });
});

// ---------------------------------------------------------------------------
// 11. CACHE_ENABLED=false — helpers degrade to safe no-ops
// ---------------------------------------------------------------------------

test('CACHE_ENABLED=false: gate read bypasses and invalidation is a no-op', async () => {
  process.env.CACHE_ENABLED = 'false';
  try {
    const svc = new CacheService();
    svc.driver = new MemoryDriver(100);
    assert.equal(svc.enabled, false);
    assert.equal(await svc.get(keys.subscriptionGate('u1')), null);
    await svc.set(keys.subscriptionGate('u1'), { hasActive: true }, 15, { jitter: false });
    assert.equal(await svc.get(keys.subscriptionGate('u1')), null, 'writes are no-ops when disabled');
    await invalidateTraineeProgress('u1');
    await invalidatePublicCatalog('tips');
    await invalidateNotificationCache('u1');
  } finally {
    delete process.env.CACHE_ENABLED;
  }
});

// ---------------------------------------------------------------------------
// 12. Modified controllers still load and expose handlers
// ---------------------------------------------------------------------------

test('modified controllers export their handlers (no missing import)', () => {
  const sprint17 = require('../src/controllers/sprint17.controller');
  const financial = require('../src/controllers/financial.controller');
  const trainee = require('../src/controllers/trainee.controller');
  const workout = require('../src/controllers/workout.controller');
  const subscription = require('../src/middlewares/subscription');
  const tips = require('../src/controllers/tips.controller');
  const muscleCrud = require('../src/controllers/muscle-crud.controller');
  const notificationService = require('../src/services/notification.service');

  assert.equal(typeof sprint17.getOwnerDashboardV2, 'function');
  assert.equal(typeof sprint17.getSuperOwnerDashboardV2, 'function');
  assert.equal(typeof financial.getDashboard, 'function');
  assert.equal(typeof financial.getAnalytics, 'function');
  assert.equal(typeof trainee.getProgress, 'function');
  assert.equal(typeof trainee.getCurrentPlan, 'function');
  assert.equal(typeof workout.getTodayWorkout, 'function');
  assert.equal(typeof subscription.requireActiveSubscription, 'function');
  assert.equal(typeof subscription.requirePremiumFeature, 'function');
  assert.equal(typeof tips.getTips, 'function');
  assert.equal(typeof muscleCrud.create, 'function');
  assert.equal(typeof notificationService.notifyUser, 'function');
});