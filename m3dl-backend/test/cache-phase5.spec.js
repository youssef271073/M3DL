/**
 * M3DL Phase 5 — Cache Invalidation & Consistency unit tests (DB-independent).
 *
 * Run: node --test test/cache-phase5.spec.js
 *
 * Strategy: an in-memory Prisma mock is injected into require.cache BEFORE any
 * module that pulls in src/config/prisma.js is loaded, so NO PostgreSQL is
 * required. The real cache.service singleton is exercised with a fresh
 * MemoryDriver per test, and the real controllers/services are invoked so the
 * DB-write → commit → invalidation → response sequencing is exercised, not
 * just simulated.
 *
 * Coverage (the 15 required Phase 5 items):
 *   #1  dependency-map contract (CACHE_DEPENDENCY_MAP.md covers all entities)
 *   #2  workout mutation → trainee/coach/leaderboard/summary invalidation
 *   #3  diet/water mutation → affected caches only
 *   #4  notifyUser() → recipient notification + unread caches
 *   #5  scope-aware leaderboard invalidation (never unrelated gyms/coaches)
 *   #6  plan mutation → dependents + no legacy plansKey
 *   #7  subscription/payment write → gate / dashboardV2 / financial isolation
 *   #8  multi-gym owner invalidation isolation
 *   #9  super-owner global vs gym-scoped analytics separation
 *   #10 getOrSet single-flight → exactly ONE factory execution
 *   #11 Redis prefix deletion uses SCAN, never KEYS
 *   #12 cache failure is non-fatal (source of truth still serves)
 *   #13 failed DB write ⇒ NO cache invalidation
 *   #14 successful DB commit + invalidation failure ⇒ API still succeeds
 *   #15 cache-key matrix has no collisions across scopes/filters/date ranges
 */
'use strict';

const { test } = require('node:test');
const assert = require('node:assert/strict');
const path = require('node:path');
const fs = require('node:fs');

// ============================================================================
// In-memory Prisma mock — a small feature-limited stand-in that supports the
// query shapes used by the write paths under test (findUnique/First/Many with
// where/select/include/orderBy/take/skip, create/update/updateMany/upsert/delete
// with where matching, count/aggregate/groupBy, $transaction).
// ============================================================================

function isPlainObject(v) {
  return v !== null && typeof v === 'object' && !(v instanceof Date) && !Array.isArray(v);
}

function clone(v) {
  if (v === null || typeof v !== 'object') return v;
  if (v instanceof Date) return new Date(v.getTime());
  if (Array.isArray(v)) return v.map(clone);
  const out = {};
  for (const k of Object.keys(v)) out[k] = clone(v[k]);
  return out;
}

function createInMemoryDb() {
  const tables = new Map(); // tableName -> Map<rowKey,row>
  const state = { failNext: null }; // test hook: `${table}.${op}` -> throw once
  const seq = { n: 0 };
  const getTable = (name) => {
    if (!tables.has(name)) tables.set(name, new Map());
    return tables.get(name);
  };
  const rowKey = (row) => row.id ?? row.name ?? row.code ?? JSON.stringify(Object.values(row).sort());

  const matches = (row, where) => {
    if (!where) return true;
    if (where.OR && Array.isArray(where.OR)) return where.OR.some((w) => matches(row, w));
    if (where.AND && Array.isArray(where.AND)) return where.AND.every((w) => matches(row, w));
    return Object.entries(where).every(([k, v]) => {
      if (v === undefined) return true;
      if (k === 'mode') return true; // Prisma case-insensitivity flag — ignore
      const rv = row[k];
      if (isPlainObject(v)) {
        if (Object.prototype.hasOwnProperty.call(v, 'in')) {
          const list = Array.isArray(v.in) ? v.in : [];
          return Array.isArray(rv) ? list.some((x) => rv.includes(x)) : list.includes(rv);
        }
        if (Object.prototype.hasOwnProperty.call(v, 'not')) return rv !== v.not;
        if (Object.prototype.hasOwnProperty.call(v, 'contains')) return String(rv == null ? '' : rv).includes(String(v.contains));
        if (Object.prototype.hasOwnProperty.call(v, 'startsWith')) return String(rv == null ? '' : rv).startsWith(String(v.startsWith));
        if (Object.prototype.hasOwnProperty.call(v, 'endsWith')) return String(rv == null ? '' : rv).endsWith(String(v.endsWith));
        if (Object.prototype.hasOwnProperty.call(v, 'some')) return Array.isArray(rv) && rv.some((item) => matches(item, v.some));
        if (['gt', 'gte', 'lt', 'lte'].some((op) => Object.prototype.hasOwnProperty.call(v, op))) {
          const a = rv instanceof Date ? rv.getTime() : rv;
          const toN = (x) => (x instanceof Date ? x.getTime() : x);
          if (Object.prototype.hasOwnProperty.call(v, 'gt') && !(a > toN(v.gt))) return false;
          if (Object.prototype.hasOwnProperty.call(v, 'gte') && !(a >= toN(v.gte))) return false;
          if (Object.prototype.hasOwnProperty.call(v, 'lt') && !(a < toN(v.lt))) return false;
          if (Object.prototype.hasOwnProperty.call(v, 'lte') && !(a <= toN(v.lte))) return false;
          return true;
        }
        return false; // compound-key / unknown filter never matches a fixture
      }
      return rv === v;
    });
  };
// Minimal relation resolvers for include/select projections used by the
  // write paths under test (workoutLog.exercise, traineeProfile.gymLinks, ...).
  const relations = {
    workoutLog: { exercise: { table: 'exercise', fk: 'exerciseId' } },
    traineeProfile: {
      gymLinks: { toManyTable: 'gymTrainee', fk: 'traineeId' },
      coachRelations: { toManyTable: 'coachTrainee', fk: 'traineeId' },
    },
    user: { traineeProfile: { toOneTable: 'traineeProfile', fk: 'userId' } },
    refundRequest: { subscription: { table: 'subscription', fk: 'subscriptionId' } },
    assignedPlan: { plan: { table: 'plan', fk: 'planId' } },
    coachTrainee: {
      trainee: { table: 'traineeProfile', fk: 'traineeId' },
      coach: { table: 'coachProfile', fk: 'coachId' },
    },
    gymTrainee: {
      trainee: { table: 'traineeProfile', fk: 'traineeId' },
      gym: { table: 'gym', fk: 'gymId' },
    },
  };

  // Include/select projection. `spec` is the { relation: {...} | true } object.
  const resolveRelation = (modelName, relKey, row) => {
    const rel = relations[modelName] ? relations[modelName][relKey] : null;
    if (!rel) return row[relKey];
    if (rel.toManyTable) {
      return [...getTable(rel.toManyTable).values()].filter((r) => r[rel.fk] === row.id);
    }
    if (rel.toOneTable) {
      return [...getTable(rel.toOneTable).values()].find((r) => r[rel.fk] === row.id);
    }
    return row[rel.fk] ? getTable(rel.table).get(row[rel.fk]) : undefined;
  };

  const project = (row, spec, modelName) => {
    if (!spec) return { ...row };
    const out = {};
    for (const [key, sub] of Object.entries(spec)) {
      if (sub === true) { out[key] = row[key]; continue; }
      if (isPlainObject(sub)) {
        const raw = resolveRelation(modelName, key, row);
        if (Array.isArray(raw)) out[key] = raw.map((r) => project(r, sub, key));
        else if (raw && typeof raw === 'object') out[key] = project(raw, sub, key);
        else out[key] = undefined;
      }
    }
    return out;
  };

  const sortRows = (rows, orderBy) => {
    const entries = Object.entries(orderBy || {});
    if (!entries.length) return [...rows];
    return [...rows].sort((a, b) => {
      for (const [k, dir] of entries) {
        const av = a[k] instanceof Date ? a[k].getTime() : a[k];
        const bv = b[k] instanceof Date ? b[k].getTime() : b[k];
        if (av === bv) continue;
        return (dir === 'desc' ? -1 : 1) * (av > bv ? 1 : -1);
      }
      return 0;
    });
  };

  const crud = (name) => {
    const failPoint = (op) => {
      if (state.failNext === `${name}.${op}`) {
        state.failNext = null;
        throw new Error(`simulated DB write failure: ${name}.${op}`);
      }
    };
    const applyInclude = (row, include) => (include ? project(row, include, name) : clone(row));
    const applySelect = (row, select) => (select ? project(row, select, name) : row);

    return {
      async findUnique({ where = {}, select, include } = {}) {
        for (const row of getTable(name).values()) {
          if (matches(row, where)) return applySelect(applyInclude(row, include), select);
        }
        return null;
      },
      async findFirst({ where = {}, orderBy, take, skip = 0, select, include } = {}) {
        const rows = sortRows([...getTable(name).values()].filter((r) => matches(r, where)), orderBy);
        const row = rows[skip] ?? null;
        if (!row) return null;
        return applySelect(applyInclude(row, include), select);
      },
      async findMany({ where = {}, orderBy, take, skip = 0, select, include } = {}) {
        let rows = sortRows([...getTable(name).values()].filter((r) => matches(r, where)), orderBy);
        if (skip) rows = rows.slice(skip);
        if (take !== undefined && take !== null) rows = rows.slice(0, Number(take));
        return rows.map((r) => applySelect(applyInclude(r, include), select));
      },
      async count({ where = {} } = {}) {
        return [...getTable(name).values()].filter((r) => matches(r, where)).length;
      },
async create({ data = {}, include } = {}) {
        failPoint('create');
        const row = clone(data);
        if (row.id === undefined) row.id = `id-${++seq.n}`;
        if (row.createdAt === undefined) row.createdAt = new Date();
        getTable(name).set(rowKey(row), clone(row));
        return applyInclude(row, include);
      },
      async update({ where = {}, data = {}, include } = {}) {
        failPoint('update');
        for (const row of getTable(name).values()) {
          if (matches(row, where)) {
            const merged = { ...row, ...clone(data), id: row.id };
            getTable(name).set(rowKey(row), merged);
            return applyInclude(merged, include);
          }
        }
        return null;
      },
      async updateMany({ where = {}, data = {} } = {}) {
        let count = 0;
        for (const row of getTable(name).values()) {
          if (matches(row, where)) {
            getTable(name).set(rowKey(row), { ...row, ...clone(data), id: row.id });
            count += 1;
          }
        }
        return { count };
      },
      async upsert({ where = {}, update, create, include } = {}) {
        for (const row of getTable(name).values()) {
          if (matches(row, where)) {
            return this.update({ where, data: update, include });
          }
        }
        return this.create({ data: create, include });
      },
      async delete({ where = {} } = {}) {
        for (const [k, row] of getTable(name).entries()) {
          if (matches(row, where)) {
            getTable(name).delete(k);
            return clone(row);
          }
        }
        return null;
      },
      async deleteMany({ where = {} } = {}) {
        const toRemove = [];
        for (const [k, row] of getTable(name).entries()) {
          if (matches(row, where)) toRemove.push(k);
        }
        toRemove.forEach((k) => getTable(name).delete(k));
        return { count: toRemove.length };
      },
      async aggregate({ where = {}, _sum, _count } = {}) {
        const rows = [...getTable(name).values()].filter((r) => matches(r, where));
        const result = {};
        if (_sum) {
          for (const field of Object.keys(_sum)) {
            result[field] = rows.reduce((acc, r) => acc + (Number(r[field]) || 0), 0);
          }
        }
        if (_count) result._count = rows.length;
        return result;
      },
      async groupBy({ by = [], where = {}, _count } = {}) {
        const counts = new Map();
        for (const r of [...getTable(name).values()].filter((row) => matches(row, where))) {
          const key = by.map((b) => r[b]).join('|');
          counts.set(key, (counts.get(key) || 0) + 1);
        }
        return [...counts.entries()].map(([key, count]) => {
          const group = { _count: _count && _count._all ? count : undefined };
          key.split('|').forEach((v, i) => { group[by[i]] = v === 'undefined' ? undefined : v; });
          return group;
        });
      },
    };
  };

  const client = new Proxy({}, {
    get(target, prop) {
      if (Object.prototype.hasOwnProperty.call(target, prop)) return target[prop];
      if (prop === '$transaction') return async (arg) => (typeof arg === 'function' ? arg(client) : arg);
      if (prop === '$connect') return async () => {};
      if (prop === '$disconnect') return async () => {};
      if (prop === '$queryRaw') return async () => [];
      if (prop === '$executeRaw') return async () => ({ count: 0 });
      if (typeof prop === 'symbol') return undefined;
      return crud(String(prop));
    },
  });

  // Test helpers attached to the client.
  client.__reset = () => { tables.clear(); state.failNext = null; };
  client.__set = (tableName, row) => { getTable(tableName).set(rowKey(row), clone(row)); };
  client.__getTable = (tableName) => getTable(tableName);
  client.__failNext = (op) => { state.failNext = op; };
  return client;
}

// ---------------------------------------------------------------------------
// Inject the mock BEFORE any module that requires src/config/prisma.js loads.
// ---------------------------------------------------------------------------
const db = createInMemoryDb();

function injectMockPrisma(mock) {
  for (const rel of ['prisma.js', 'database.js']) {
    const file = path.join(__dirname, '..', 'src', 'config', rel);
    const resolved = require.resolve(file);
    require.cache[resolved] = {
      id: resolved,
      filename: resolved,
      loaded: true,
      exports: mock,
      children: [],
      paths: [],
    };
  }
}
injectMockPrisma(db);

// ============================================================================
// Real modules — cache.service (singleton) + the controllers under test.
// ============================================================================
const cacheModule = require('../src/services/cache.service');
const {
  keys,
  MemoryDriver,
  CacheService,
  RedisDriver,
  invalidateLeaderboardForTrainee,
  invalidateLeaderboardForUser,
  invalidatePlanDependents,
  invalidatePaymentSubscriptionWrite,
  invalidateNotificationCache,
  invalidateDashboardV2ForGym,
  invalidateFinancialForGym,
  invalidateGymDashboard,
  invalidatePublicCatalog,
  invalidateTraineeProgress,
} = cacheModule;
// ============================================================================
// Test helpers
// ============================================================================

function resetCache() {
  cacheModule.enabled = true;
  cacheModule.driver = new MemoryDriver(1000);
  cacheModule.hits = 0;
  cacheModule.misses = 0;
  cacheModule.errors = 0;
  cacheModule.inFlight.clear();
}

async function setVal(key, value, ttl = 60) {
  await cacheModule.set(key, value, ttl, { jitter: false });
}

function mockRes() {
  const res = { statusCode: null, body: null };
  res.status = (code) => { res.statusCode = code; return res; };
  res.json = (body) => { res.body = body; return res; };
  return res;
}

/** Seed a small world: trainee tp1 (user u1) linked to coach cp1 and gym g1. */
function seedWorld() {
  db.__reset();
  db.__set('user', { id: 'u1', name: 'Trainee One', role: 'trainee', showRealName: true, showProfilePicture: true });
  db.__set('user', { id: 'u2', name: 'Trainee Two', role: 'trainee', showRealName: true, showProfilePicture: true });
  db.__set('traineeProfile', { id: 'tp1', userId: 'u1' });
  db.__set('traineeProfile', { id: 'tp2', userId: 'u2' });
  db.__set('coachProfile', { id: 'cp1', userId: 'uc1' });
  db.__set('coachProfile', { id: 'cp2', userId: 'uc2' });
  db.__set('coachTrainee', { id: 'ct1', coachId: 'cp1', traineeId: 'tp1', status: 'active' });
  db.__set('coachTrainee', { id: 'ct2', coachId: 'cp2', traineeId: 'tp2', status: 'active' });
  db.__set('gymTrainee', { id: 'gt1', gymId: 'g1', traineeId: 'tp1' });
  db.__set('gymTrainee', { id: 'gt2', gymId: 'g2', traineeId: 'tp2' });
  db.__set('gym', { id: 'g1', ownerId: 'o1' });
  db.__set('gym', { id: 'g2', ownerId: 'o2' });
  db.__set('exercise', { id: 'e1', name: 'Squat', muscle: 'legs' });
}

// ============================================================================
// #1 — Dependency-map contract
// ============================================================================

test('Phase5 #1 — CACHE_DEPENDENCY_MAP.md documents every cached entity + invalidator', () => {
  const mapPath = path.join(__dirname, '..', 'CACHE_DEPENDENCY_MAP.md');
  assert.ok(fs.existsSync(mapPath), 'CACHE_DEPENDENCY_MAP.md must exist in the backend root');
  const content = fs.readFileSync(mapPath, 'utf8').toLowerCase();
  const required = [
    'gym catalog', 'gym-by-code', 'coach list', 'volunteer coaches', 'packages',
    'exercise guides', 'exercises', 'muscles', 'tips', 'legal',
    'water status', 'workout stats', 'streak', 'achievements', 'leaderboard',
    'trainee progress', 'coach dashboard', 'owner dashboard', 'super-owner dashboard',
    'financial analytics', 'payment analytics', 'application statistics',
    'notifications', 'unread count', 'conversation participants',
  ];
  for (const entity of required) {
    assert.ok(content.includes(entity), `CACHE_DEPENDENCY_MAP.md must document: ${entity}`);
  }
  // An entity with NO documented invalidation path is a gap for this phase.
  assert.ok(content.includes('missing'), 'map must have a "missing paths found & fixed" section');
  assert.ok(content.includes('fixed'), 'map must record which gaps were closed');
});
// ============================================================================
// #2 — Workout mutation invalidation (end-to-end through the real controller)
// ============================================================================

test('Phase5 #2 — createWorkoutLog invalidates affected caches and nothing else', async () => {
  seedWorld();
  resetCache();
  const workout = require('../src/controllers/workout.controller');

  await setVal(keys.leaderboard('coach', 'cp1', 'overall', 10), 'l1');
  await setVal(keys.leaderboard('gym', 'g1', 'overall', 10), 'l2');
  await setVal(keys.leaderboard('coach', 'cp2', 'overall', 10), 'l3'); // unrelated coach
  await setVal(keys.leaderboard('gym', 'g2', 'overall', 10), 'l4'); // unrelated gym
  await setVal(keys.leaderboard('global', 'all', 'overall', 10), 'l5'); // global survives
  await setVal(keys.coachDashboard('cp1'), { logsCount: 1 });
  await setVal(keys.coachDashboard('cp2'), {}); // unrelated coach
  await setVal(keys.todayWorkout('u1'), { hasPlan: false });
  await setVal(keys.traineeProgress('u1', 'r1'), {});
  await setVal(keys.traineeWorkoutStats('u1'), {});
  await setVal(keys.waterStatus('u1'), {});
  await setVal(keys.myStreak('u1'), {});

  const res = mockRes();
  let nextErr = null;
  await workout.createWorkoutLog({
    user: { id: 'u1' },
    traineeProfile: { id: 'tp1', userId: 'u1' },
    body: { exerciseId: 'e1', weightKg: 60, reps: 10 },
  }, res, (e) => { nextErr = e; });

  assert.equal(nextErr, null, 'no handler error');
  assert.equal(res.statusCode, 201, 'workout log committed + returned');

  // Affected caches are gone:
  assert.equal(await cacheModule.get(keys.leaderboard('coach', 'cp1', 'overall', 10)), null);
  assert.equal(await cacheModule.get(keys.leaderboard('gym', 'g1', 'overall', 10)), null);
  assert.equal(await cacheModule.get(keys.coachDashboard('cp1')), null);
  assert.equal(await cacheModule.get(keys.todayWorkout('u1')), null);
  assert.equal(await cacheModule.get(keys.traineeProgress('u1', 'r1')), null);
  assert.equal(await cacheModule.get(keys.traineeWorkoutStats('u1')), null);
  assert.equal(await cacheModule.get(keys.waterStatus('u1')), null);
  assert.equal(await cacheModule.get(keys.myStreak('u1')), null);

  // Unrelated scopes are preserved (scope-aware, no global flushes):
  assert.notEqual(await cacheModule.get(keys.leaderboard('coach', 'cp2', 'overall', 10)), null);
  assert.notEqual(await cacheModule.get(keys.leaderboard('gym', 'g2', 'overall', 10)), null);
  assert.notEqual(await cacheModule.get(keys.leaderboard('global', 'all', 'overall', 10)), null);
  assert.notEqual(await cacheModule.get(keys.coachDashboard('cp2')), null);
});

// ============================================================================
// #3 — Diet/water mutation invalidation (end-to-end through the real controller)
// ============================================================================

test('Phase5 #3 — diet meal completion invalidates leaderboard/progress/coach caches', async () => {
  seedWorld();
  resetCache();
  const diet = require('../src/controllers/diet.controller');

  await setVal(keys.leaderboard('coach', 'cp1', 'best_diet_compliance', 10), 'd1');
  await setVal(keys.leaderboard('gym', 'g1', 'best_diet_compliance', 10), 'd2');
  await setVal(keys.leaderboard('coach', 'cp2', 'best_diet_compliance', 10), 'd3'); // unrelated
  await setVal(keys.traineeProgress('u1', 'r1'), {});
  await setVal(keys.coachDashboard('cp1'), {});

  const res = mockRes();
  let nextErr = null;
  await diet.markMealDone({
    user: { id: 'u1', role: 'trainee' },
    traineeProfile: { id: 'tp1', userId: 'u1' },
    params: { mealId: 'meal-x' },
  }, res, (e) => { nextErr = e; });

  assert.equal(nextErr, null);
  assert.equal(res.statusCode, 200);
  assert.equal(await cacheModule.get(keys.leaderboard('coach', 'cp1', 'best_diet_compliance', 10)), null);
  assert.equal(await cacheModule.get(keys.leaderboard('gym', 'g1', 'best_diet_compliance', 10)), null);
  assert.equal(await cacheModule.get(keys.traineeProgress('u1', 'r1')), null);
  assert.equal(await cacheModule.get(keys.coachDashboard('cp1')), null);
  assert.notEqual(await cacheModule.get(keys.leaderboard('coach', 'cp2', 'best_diet_compliance', 10)), null,
    'unrelated coach scope survives');
});

test('Phase5 #3b — logWater invalidates the water/summary/progress caches only', async () => {
  seedWorld();
  resetCache();
  const diet = require('../src/controllers/diet.controller');

  await setVal(keys.waterStatus('u1'), {});
  await setVal(keys.traineeWorkoutStats('u1'), {});
  await setVal(keys.myStreak('u1'), {});
  await setVal(keys.yearlyStreak('u1', 2025), {});
  await setVal(keys.traineeProgress('u1', 'r1'), {});
  await setVal(keys.coachDashboard('cp1'), {}); // NOT affected by a water log

  const res = mockRes();
  let nextErr = null;
  await diet.logWater({
    user: { id: 'u1', role: 'trainee' },
    traineeProfile: { id: 'tp1', userId: 'u1' },
    body: { amountLiters: 0.5 },
  }, res, (e) => { nextErr = e; });

  assert.equal(nextErr, null);
  assert.equal(res.statusCode, 201);
  assert.equal(await cacheModule.get(keys.waterStatus('u1')), null);
  assert.equal(await cacheModule.get(keys.traineeWorkoutStats('u1')), null);
  assert.equal(await cacheModule.get(keys.myStreak('u1')), null);
  assert.equal(await cacheModule.get(keys.yearlyStreak('u1', 2025)), null);
  assert.equal(await cacheModule.get(keys.traineeProgress('u1', 'r1')), null);
  assert.notEqual(await cacheModule.get(keys.coachDashboard('cp1')), null,
    'water logs do not change coach dashboard counters');
});
// ============================================================================
// #4 — notifyUser() is the central notification invalidation point
// ============================================================================

test('Phase5 #4 — notifyUser() invalidates the recipient notification + unread caches', async () => {
  db.__reset();
  resetCache();
  const notificationService = require('../src/services/notification.service');

  await setVal(keys.unreadCount('u1'), 3);
  await setVal('m3dl:user:u1:notifications:aaaaaaaaaaaaaaaa', [{ id: 'n1' }]);
  await setVal('m3dl:user:u2:notifications:aaaaaaaaaaaaaaaa', [{ id: 'n2' }]); // untouched user

  const notification = await notificationService.notifyUser({
    userId: 'u1',
    title: 'Test',
    message: 'Hello',
    category: 'system',
    priority: 'normal',
  });

  assert.ok(notification, 'notification was created');
  assert.ok(notification.userId === 'u1');
  assert.ok(notification.id, 'mock generated an id');
  assert.equal(await cacheModule.get(keys.unreadCount('u1')), null);
  assert.equal(await cacheModule.get('m3dl:user:u1:notifications:aaaaaaaaaaaaaaaa'), null);
  assert.notEqual(await cacheModule.get('m3dl:user:u2:notifications:aaaaaaaaaaaaaaaa'), null,
    'other users are never invalidated');

  // The central helper is also exported for chat/read/delete paths.
  await notificationService.invalidateRecipientNotificationCaches(['u2']);
  assert.equal(await cacheModule.get('m3dl:user:u2:notifications:aaaaaaaaaaaaaaaa'), null);
  assert.equal(await cacheModule.get(keys.unreadCount('u2')), null);
});

// ============================================================================
// #5 — Scope-aware leaderboard invalidation
// ============================================================================

test('Phase5 #5 — invalidateLeaderboardForTrainee is scope-aware', async () => {
  seedWorld();
  resetCache();

  await setVal(keys.leaderboard('coach', 'cp1', 'overall', 10), 'a');
  await setVal(keys.leaderboard('gym', 'g1', 'overall', 10), 'b');
  await setVal(keys.leaderboard('coach', 'cp2', 'overall', 10), 'c'); // unrelated coach
  await setVal(keys.leaderboard('gym', 'g2', 'overall', 10), 'd'); // unrelated gym
  await setVal(keys.leaderboard('global', 'all', 'overall', 10), 'g'); // global untouched

  await invalidateLeaderboardForTrainee('tp1');

  assert.equal(await cacheModule.get(keys.leaderboard('coach', 'cp1', 'overall', 10)), null);
  assert.equal(await cacheModule.get(keys.leaderboard('gym', 'g1', 'overall', 10)), null);
  assert.notEqual(await cacheModule.get(keys.leaderboard('coach', 'cp2', 'overall', 10)), null);
  assert.notEqual(await cacheModule.get(keys.leaderboard('gym', 'g2', 'overall', 10)), null);
  assert.notEqual(await cacheModule.get(keys.leaderboard('global', 'all', 'overall', 10)), null);
});

test('Phase5 #5b — display-field writes (name/avatar) invalidate only the user\'s scopes', async () => {
  seedWorld();
  resetCache();

  await setVal(keys.leaderboard('coach', 'cp1', 'overall', 10), 'a');
  await setVal(keys.leaderboard('coach', 'cp2', 'overall', 10), 'c');
  await setVal(keys.leaderboard('gym', 'g2', 'overall', 10), 'd');

  await invalidateLeaderboardForUser('u1'); // resolves tp1 -> scopes cp1 + g1

  assert.equal(await cacheModule.get(keys.leaderboard('coach', 'cp1', 'overall', 10)), null);
  assert.notEqual(await cacheModule.get(keys.leaderboard('coach', 'cp2', 'overall', 10)), null);
  assert.notEqual(await cacheModule.get(keys.leaderboard('gym', 'g2', 'overall', 10)), null);
});

// ============================================================================
// #6 — Plan mutation invalidation (no legacy plansKey anywhere)
// ============================================================================

test('Phase5 #6 — invalidatePlanDependents clears every assigned trainee snapshot', async () => {
  db.__reset();
  resetCache();
  db.__set('traineeProfile', { id: 'tp1', userId: 'u1' });
  db.__set('traineeProfile', { id: 'tp2', userId: 'u2' });
  db.__set('assignedPlan', { id: 'ap1', planId: 'p1', traineeId: 'tp1', isActive: true });
  db.__set('assignedPlan', { id: 'ap2', planId: 'p1', traineeId: 'tp2', isActive: true });

  await setVal(keys.currentPlan('u1'), { title: 'x' });
  await setVal(keys.currentPlan('u2'), { title: 'x' });
  await setVal(keys.todayWorkout('u1'), {});
  await setVal(keys.todayWorkout('u2'), {});
  await setVal(keys.currentPlan('u9'), { title: 'unrelated' });

  await invalidatePlanDependents('p1');

  assert.equal(await cacheModule.get(keys.currentPlan('u1')), null);
  assert.equal(await cacheModule.get(keys.currentPlan('u2')), null);
  assert.equal(await cacheModule.get(keys.todayWorkout('u1')), null);
  assert.equal(await cacheModule.get(keys.todayWorkout('u2')), null);
  assert.notEqual(await cacheModule.get(keys.currentPlan('u9')), null, 'unassigned user untouched');
});

test('Phase5 #6b — plan.controller has no legacy plansKey and wires invalidatePlanDependents', () => {
  const source = fs.readFileSync(
    path.join(__dirname, '..', 'src', 'controllers', 'plan.controller.js'),
    'utf8',
  );
  assert.ok(!/cache\.plansKey\s*\(/.test(source), 'legacy cache.plansKey() must be gone');
  assert.ok(!/require\(['"]\.\.\/utils\/cache['"]\)/.test(source), 'utils/cache import must be gone');
  assert.ok(source.includes('invalidatePlanDependents'), 'plan writes must call invalidatePlanDependents');
  assert.ok(source.includes('invalidateCoachDashboardsForUsers'), 'assignPlan must invalidate affected coach dashboards');
});
// ============================================================================
// #7 — Payment/subscription write invalidation
// ============================================================================

test('Phase5 #7 — invalidatePaymentSubscriptionWrite hits gate/dashboards/financial/super scopes', async () => {
  db.__reset();
  resetCache();
  db.__set('traineeProfile', { id: 'tp1', userId: 'u1' });
  db.__set('gymTrainee', { id: 'gt1', gymId: 'g1', traineeId: 'tp1' });
  db.__set('gym', { id: 'g1', ownerId: 'o1' });

  await setVal(keys.subscriptionGate('u1'), { hasActive: false });
  await setVal(keys.ownerDashboard('g1'), {});
  await setVal(keys.dashboardV2('g1'), {});
  await setVal(keys.financialDashboard('gym', 'g1', 'r1'), {});
  await setVal(keys.superDashboardV2(), {});
  await setVal(keys.financialDashboard('gym', 'g2', 'r1'), {}); // unrelated gym survives
  await setVal(keys.dashboardV2('g2'), {}); // unrelated gym survives

  await invalidatePaymentSubscriptionWrite('tp1');

  assert.equal(await cacheModule.get(keys.subscriptionGate('u1')), null);
  assert.equal(await cacheModule.get(keys.ownerDashboard('g1')), null);
  assert.equal(await cacheModule.get(keys.dashboardV2('g1')), null);
  assert.equal(await cacheModule.get(keys.financialDashboard('gym', 'g1', 'r1')), null);
  assert.equal(await cacheModule.get(keys.superDashboardV2()), null,
    'super-owner global aggregates depend on subscription state');
  assert.notEqual(await cacheModule.get(keys.financialDashboard('gym', 'g2', 'r1')), null,
    'another gym is never invalidated');
  assert.notEqual(await cacheModule.get(keys.dashboardV2('g2')), null,
    'another gym is never invalidated');
});

test('Phase5 #7b — payment.controller wires invalidatePaymentSubscriptionWrite after approveRefund', () => {
  const source = fs.readFileSync(
    path.join(__dirname, '..', 'src', 'controllers', 'payment.controller.js'),
    'utf8',
  );
  // The upgraded refund-approval path invalidates the full gate/dashboard/financial set.
  assert.ok(source.includes('invalidatePaymentSubscriptionWrite(refund.traineeId)'),
    'approveRefund must invalidate the full payment/subscription cache set');
  const notificationService = require('../src/services/notification.service');
  assert.equal(typeof notificationService.notifyUser, 'function');
});
// ============================================================================
// #8 — Multi-gym owner isolation
// ============================================================================

test('Phase5 #8 — multi-gym owner dashboards stay isolated across gyms', async () => {
  db.__reset();
  resetCache();
  db.__set('gym', { id: 'g1', ownerId: 'o1' });
  db.__set('gym', { id: 'g2', ownerId: 'o2' });
  db.__set('gym', { id: 'g3', ownerId: 'o2' });

  // Single-gym owner (o1) vs multi-gym owner (o2) — sorted combo keys.
  const comboO1 = keys.dashboardV2('g1');
  const singleO2 = keys.dashboardV2('g2');
  const comboO2 = keys.dashboardV2(['g2', 'g3']);
  await setVal(comboO1, {});
  await setVal(singleO2, {});
  await setVal(comboO2, {});

  await invalidateDashboardV2ForGym('g1');

  assert.equal(await cacheModule.get(comboO1), null, 'gym g1 dashboard cleared');
  assert.notEqual(await cacheModule.get(singleO2), null, 'owner o2 single-gym dashboard survives');
  assert.notEqual(await cacheModule.get(comboO2), null, 'owner o2 multi-gym combo survives');
});

test('Phase5 #8b — invalidateGymDashboard recomputes the sorted owner combo, never leaks', async () => {
  db.__reset();
  resetCache();
  db.__set('gym', { id: 'g1', ownerId: 'o1' });
  db.__set('gym', { id: 'g2', ownerId: 'o1' });
  db.__set('gym', { id: 'g3', ownerId: 'o2' });

  const comboO1 = keys.ownerDashboard(['g1', 'g2']);
  const singleG1 = keys.ownerDashboard('g1');
  const dashboardG3 = keys.ownerDashboard('g3');
  await setVal(comboO1, {});
  await setVal(singleG1, {});
  await setVal(dashboardG3, {});

  await invalidateGymDashboard('g1');

  assert.equal(await cacheModule.get(comboO1), null, 'o1 combo (contains g1) cleared');
  assert.equal(await cacheModule.get(singleG1), null, 'stale single-gym o1 key also cleared');
  assert.notEqual(await cacheModule.get(dashboardG3), null, 'owner o2 dashboards never touched');
});

// ============================================================================
// #9 — Super-owner global vs gym-scoped analytics never collide
// ============================================================================

test('Phase5 #9 — global aggregate keys and gym-scoped analytics are distinct by construction', () => {
  // Key shapes prove a gym-scoped request can never reuse a global result.
  assert.notEqual(keys.financialDashboard('gym', 'g1', 'r1'), keys.financialDashboard('gym', 'g2', 'r1'));
  assert.notEqual(keys.financialDashboard('gym', 'g1', 'r1'), keys.financialDashboard('global', 'all', 'r1'));
  assert.notEqual(keys.financialDashboard('gym', 'g1', 'r1'), keys.financialAnalytics());
  assert.ok(keys.financialDashboard('gym', 'g1', 'r1').startsWith('m3dl:financial:gym:g1:'));
  assert.ok(keys.financialDashboard('global', 'all', 'r1').startsWith('m3dl:financial:global:'));
  assert.ok(keys.paymentAnalytics().startsWith('m3dl:financial:global:'));
  assert.notEqual(keys.superDashboardV2(), keys.superDashboardKpis());
  assert.notEqual(keys.superDashboardV2(), keys.financialAnalytics());
});

test('Phase5 #9b — financial invalidation clears global aggregates, leaves unrelated keys intact', async () => {
  db.__reset();
  resetCache();
  db.__set('gym', { id: 'g1', ownerId: 'o1' });

  await setVal(keys.financialDashboard('gym', 'g1', 'r1'), {});
  await setVal(keys.financialAnalytics(), {});
  await setVal(keys.superPlatformFinancial(), {});
  await setVal(keys.paymentAnalytics() + ':ab12cd34', {});
  await setVal(keys.superDashboardV2(), {}); // NOT a financial key

  await invalidateFinancialForGym('g1');

  assert.equal(await cacheModule.get(keys.financialDashboard('gym', 'g1', 'r1')), null);
  assert.equal(await cacheModule.get(keys.financialAnalytics()), null);
  assert.equal(await cacheModule.get(keys.superPlatformFinancial()), null);
  assert.equal(await cacheModule.get(keys.paymentAnalytics() + ':ab12cd34'), null);
  assert.notEqual(await cacheModule.get(keys.superDashboardV2()), null,
    'super dashboard is cleared by its own helper, not by financial prefix deletion');
});
// ============================================================================
// #10 — Cache-miss concurrency → exactly ONE factory execution
// ============================================================================

test('Phase5 #10 — getOrSet coalesces a burst of concurrent misses into one factory call', async () => {
  const svc = new CacheService();
  svc.enabled = true;
  svc.driver = new MemoryDriver(1000);
  svc.hits = 0;
  svc.misses = 0;
  svc.errors = 0;
  svc.inFlight.clear();

  let calls = 0;
  const results = await Promise.all(
    Array.from({ length: 25 }, () => svc.getOrSet(
      'm3dl:test:stampede',
      async () => {
        calls += 1;
        await new Promise((r) => setTimeout(r, 10));
        return { n: calls };
      },
      60,
    )),
  );

  assert.equal(calls, 1, 'single flight: async factory ran once for the whole burst');
  assert.ok(results.every((r) => r.n === 1), 'every waiter receives the SAME payload');

  // An invalidation + fresh burst still runs the factory exactly once.
  await svc.delete('m3dl:test:stampede');
  const again = await Promise.all(
    Array.from({ length: 10 }, () => svc.getOrSet(
      'm3dl:test:stampede',
      async () => { calls += 1; return { n: calls }; },
      60,
    )),
  );
  assert.equal(calls, 2, 'after invalidation exactly one rebuild');
  assert.ok(again.every((r) => r.n === 2));
});

// ============================================================================
// #11 — Redis prefix deletion uses SCAN (never KEYS)
// ============================================================================

test('Phase5 #11 — RedisDriver.deleteByPrefix scans, never blocks with KEYS, and re-checks offsets', async () => {
  const driver = new RedisDriver();
  const scanned = [];
  const deleted = [];
  driver.available = true;
  driver.client = {
    async scan(cursor, opts) {
      scanned.push({ cursor, match: opts.match, count: opts.count });
      if (cursor === '0') {
        return ['7', [
          'm3dl:leaderboard:gym:g1:overall:5',
          'm3dl:leaderboard:gym:g1:strongest:10',
          'm3dl:leaderboard:gym:g10:overall:5',
          'm3dl:leaderboard:gym:g2:overall:5',
        ]];
      }
      return ['0', ['m3dl:leaderboard:gym:g1:best_diet_compliance:50']];
    },
    async del(...keys) { deleted.push(...keys); return keys.length; },
    keys: async () => { throw new Error('KEYS must never be called'); },
  };

  await driver.deleteByPrefix('m3dl:leaderboard:gym:g1:'); // trailing ':' = exact namespace

  assert.ok(scanned.length >= 2, 'SCAN loop iterates until cursor 0');
  assert.ok(scanned.every((s) => s.match === 'm3dl:leaderboard:gym:g1:*'), 'match pattern is prefix-based');
  assert.ok(deleted.includes('m3dl:leaderboard:gym:g1:overall:5'));
  assert.ok(deleted.includes('m3dl:leaderboard:gym:g1:strongest:10'));
  assert.ok(deleted.includes('m3dl:leaderboard:gym:g1:best_diet_compliance:50'));
  assert.ok(!deleted.includes('m3dl:leaderboard:gym:g10:overall:5'), 'trailing-colon prefix never leaks into g10');
  assert.ok(!deleted.includes('m3dl:leaderboard:gym:g2:overall:5'), 'unrelated namespace never deleted');

  // Empty prefix is a safe no-op — never a factory reset.
  scanned.length = 0;
  await driver.deleteByPrefix('');
  await driver.deleteByPrefix('   ');
  assert.equal(scanned.length, 0);
});

// ============================================================================
// #12 — Cache failure is non-fatal (source of truth still serves)
// ============================================================================

test('Phase5 #12 — a broken cache driver degrades every read/write/invalidate path', async () => {
  seedWorld();
  resetCache();
  const broken = {
    get: async () => { throw new Error('driver down'); },
    set: async () => { throw new Error('driver down'); },
    delete: async () => { throw new Error('driver down'); },
    deleteByPrefix: async () => { throw new Error('driver down'); },
  };
  cacheModule.driver = broken;

  // Domain invalidation helpers must NOT throw.
  await assert.doesNotReject(() => invalidateTraineeProgress('u1'));
  await assert.doesNotReject(() => invalidatePublicCatalog('exercises'));
  await assert.doesNotReject(() => invalidateNotificationCache('u1'));

  // DB-resolving helpers degrade (mock DB works, driver ops fail) — no throw.
  await assert.doesNotReject(() => invalidateLeaderboardForTrainee('tp1'));
  await assert.doesNotReject(() => invalidateLeaderboardForUser('u1'));
  await assert.doesNotReject(() => invalidatePlanDependents('p1'));

  // getOrSet falls through to the DB factory, and set() failure is swallowed.
  const svc = new CacheService();
  svc.enabled = true;
  svc.driver = broken;
  svc.inFlight.clear();
  let calls = 0;
  const value = await svc.getOrSet('m3dl:test:degraded', async () => {
    calls += 1;
    return { ok: true };
  }, 60);
  assert.deepEqual(value, { ok: true });
  assert.equal(calls, 1, 'factory ran despite broken cache');

  // Invocation-through-controller still returns API success.
  resetCache();
  cacheModule.driver = broken;
  const workout = require('../src/controllers/workout.controller');
  const res = mockRes();
  let nextErr = null;
  await workout.createWorkoutLog({
    user: { id: 'u1' },
    traineeProfile: { id: 'tp1', userId: 'u1' },
    body: { exerciseId: 'e1', weightKg: 60, reps: 10 },
  }, res, (e) => { nextErr = e; });
  assert.equal(nextErr, null);
  assert.equal(res.statusCode, 201, 'cache failure must never break the business write');
});
// ============================================================================
// #13 — A failed DB write triggers NO cache invalidation
// ============================================================================

test('Phase5 #13 — failed DB commit ⇒ no invalidation, error propagates', async () => {
  seedWorld();
  resetCache();
  db.__failNext('workoutLog.create'); // next create on workoutLog throws

  await setVal(keys.leaderboard('gym', 'g1', 'overall', 10), 'x');
  await setVal(keys.todayWorkout('u1'), {});
  await setVal(keys.coachDashboard('cp1'), {});

  const workout = require('../src/controllers/workout.controller');
  const res = mockRes();
  let nextErr = null;
  await workout.createWorkoutLog({
    user: { id: 'u1' },
    traineeProfile: { id: 'tp1', userId: 'u1' },
    body: { exerciseId: 'e1', weightKg: 60, reps: 10 },
  }, res, (e) => { nextErr = e; });

  assert.ok(nextErr, 'the DB failure reaches the error handler');
  assert.equal(res.statusCode, null, 'no success response before the commit');
  assert.notEqual(await cacheModule.get(keys.leaderboard('gym', 'g1', 'overall', 10)), null,
    'no invalidation ran — the write never committed');
  assert.notEqual(await cacheModule.get(keys.todayWorkout('u1')), null);
  assert.notEqual(await cacheModule.get(keys.coachDashboard('cp1')), null);
});

// ============================================================================
// #14 — Successful DB commit + cache invalidation failure ⇒ API still succeeds
// ============================================================================

test('Phase5 #14 — invalidation failure after a successful commit keeps the API response success', async () => {
  seedWorld();
  resetCache();
  let deleteAttempts = 0;
  cacheModule.driver = {
    get: async () => null,
    set: async () => {},
    delete: async () => { deleteAttempts += 1; throw new Error('redis down'); },
    deleteByPrefix: async () => { deleteAttempts += 1; throw new Error('redis down'); },
  };

  const workout = require('../src/controllers/workout.controller');
  const res = mockRes();
  let nextErr = null;
  await workout.createWorkoutLog({
    user: { id: 'u1' },
    traineeProfile: { id: 'tp1', userId: 'u1' },
    body: { exerciseId: 'e1', weightKg: 60, reps: 10 },
  }, res, (e) => { nextErr = e; });

  assert.equal(nextErr, null, 'no handler error');
  assert.equal(res.statusCode, 201, 'the committed write is still an API success');
  assert.ok(deleteAttempts > 0, 'cache invalidation was genuinely attempted and failed');
});

// ============================================================================
// #15 — Cache-key collision matrix
// ============================================================================

test('Phase5 #15 — keys for different scopes/filters/date ranges never collide', () => {
  const matrix = [
    // user-scoped summaries
    keys.waterStatus('u1'), keys.waterStatus('u2'),
    keys.traineeWorkoutStats('u1'), keys.traineeWorkoutStats('u2'),
    keys.myStreak('u1'), keys.yearlyStreak('u1', 2024), keys.yearlyStreak('u1', 2025),
    keys.traineeProgress('u1', 'r1'), keys.traineeProgress('u1', 'r2'), keys.traineeProgress('u2', 'r1'),
    keys.todayWorkout('u1'), keys.currentPlan('u1'),
    keys.subscriptionGate('u1'), keys.unreadCount('u1'),
    // leaderboard scope matrix
    keys.leaderboard('gym', 'g1', 'overall', 10), keys.leaderboard('gym', 'g2', 'overall', 10),
    keys.leaderboard('coach', 'c1', 'overall', 10), keys.leaderboard('coach', 'c1', 'strongest', 10),
    keys.leaderboard('coach', 'c1', 'overall', 50), keys.leaderboard('global', 'all', 'overall', 10),
    keys.leaderboard('global', 'all', 'overall', 1000),
    // financial scope + date-range matrix
    keys.financialDashboard('gym', 'g1', 'range-a'), keys.financialDashboard('gym', 'g2', 'range-a'),
    keys.financialDashboard('gym', 'g1', 'range-b'), keys.financialDashboard('global', 'all', 'range-a'),
    keys.financialAnalytics(), keys.superPlatformFinancial(),
    keys.paymentAnalytics(), keys.paymentAnalytics() + ':aa11bb22',
    // notification filter variants (hash-encoded)
    'm3dl:user:u1:notifications:aaaaaaaaaaaaaaaa',
    'm3dl:user:u1:notifications:bbbbbbbbbbbbbbbb',
    'm3dl:user:u2:notifications:aaaaaaaaaaaaaaaa',
    // dashboards / catalogs / super scope
    keys.dashboardV2(['g1', 'g2']), keys.dashboardV2(['g1']), keys.dashboardV2(['g1', 'g3']),
    keys.ownerDashboard(['g1', 'g2']), keys.ownerDashboard('g1'),
    keys.coachDashboard('c1'), keys.coachDashboard('c2'),
    keys.publicCatalog('gyms', '1:10'), keys.publicCatalog('gyms', 'code:ABC'),
    keys.publicCatalog('gyms', 'g1:coaches'), keys.publicCatalog('exercises', 'all'),
    keys.conversationParticipants('conv1'),
    keys.superDashboardV2(), keys.superDashboardKpis(), keys.applicationStats(),
  ];
  assert.equal(new Set(matrix).size, matrix.length, 'every cache key must be unique in the matrix');
  // sanity: no PII in keys (no raw names/emails/tokens).
  for (const key of matrix) {
    assert.ok(!/name|email|password|token|[A-Za-z]+@[A-Za-z]/.test(key),
      `key must not embed PII: ${key}`);
  }
});