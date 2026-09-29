/**
 * M3DL Phase 2 — Cache consolidation unit tests (DB-independent).
 *
 * Run: node --test test/cache-phase2.spec.js
 *
 * Covers:
 *   1. Leaderboard cache-key normalization (scope/limit collisions).
 *   2. MemoryDriver bounded memory + prefix deletion safety.
 *   3. RedisDriver prefix deletion via SCAN (never KEYS), empty-prefix no-op.
 *   4. getOrSet single-flight (one factory under concurrency), regeneration
 *      after invalidation, factory-error propagation.
 *   5. Cache driver failure degradation (fallback to source of truth).
 *   6. CACHE_ENABLED=false bypass/no-op behavior.
 *   7. Plan controller regression — removed legacy cache / plansKey crash.
 */
'use strict';

const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

const {
  MemoryDriver,
  RedisDriver,
  CacheService,
  keys,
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

// ---------------------------------------------------------------------------
// 1. Leaderboard key normalization
// ---------------------------------------------------------------------------

test('leaderboard keys: same scope reuses same key', () => {
  assert.equal(keys.leaderboard('coach', 'c1', 'overall', 5), keys.leaderboard('coach', 'c1', 'overall', 5));
});

test('leaderboard keys: different scopes never share a key', () => {
  const a = keys.leaderboard('coach', 'c1', 'overall', 5);
  const b = keys.leaderboard('coach', 'c2', 'overall', 5);
  const c = keys.leaderboard('gym', 'c1', 'overall', 5);
  const d = keys.leaderboard('global', 'all', 'overall', 5);
  assert.notEqual(a, b);
  assert.notEqual(a, c);
  assert.notEqual(a, d);
});

test('leaderboard keys: different limits and categories do not collide', () => {
  assert.notEqual(keys.leaderboard('coach', 'c1', 'overall', 5), keys.leaderboard('coach', 'c1', 'overall', 50));
  assert.notEqual(keys.leaderboard('coach', 'c1', 'overall', 5), keys.leaderboard('coach', 'c1', 'strongest', 5));
});

test('leaderboard keys: expected shape m3dl:leaderboard:{scopeType}:{scopeId}:{category}:{limit}', () => {
  assert.equal(keys.leaderboard('coach', 'c1', 'overall', 5), 'm3dl:leaderboard:coach:c1:overall:5');
  assert.equal(keys.leaderboard('gym', 'g1', 'best_diet_compliance', 50), 'm3dl:leaderboard:gym:g1:best_diet_compliance:50');
  assert.equal(keys.leaderboard('global', 'all', 'overall', 1000), 'm3dl:leaderboard:global:all:overall:1000');
});

test('leaderboard scope prefix invalidates all variants of that scope only', () => {
  const prefix = keys.leaderboardScopePrefix('coach', 'c1');
  assert.equal(prefix, 'm3dl:leaderboard:coach:c1:');
  assert.ok(keys.leaderboard('coach', 'c1', 'overall', 5).startsWith(prefix));
  assert.ok(keys.leaderboard('coach', 'c1', 'strongest', 10).startsWith(prefix));
  // other scopes are NOT under this prefix
  assert.ok(!keys.leaderboard('coach', 'c2', 'overall', 5).startsWith(prefix));
  assert.ok(!keys.leaderboard('gym', 'c1', 'overall', 5).startsWith(prefix));

  const catPrefix = keys.leaderboardScopePrefix('coach', 'c1', 'overall');
  assert.ok(keys.leaderboard('coach', 'c1', 'overall', 5).startsWith(catPrefix));
  assert.ok(!keys.leaderboard('coach', 'c1', 'strongest', 5).startsWith(catPrefix));
});
// ---------------------------------------------------------------------------
// 2. MemoryDriver
// ---------------------------------------------------------------------------

test('MemoryDriver: bounded memory evicts oldest when over the cap', async () => {
  const driver = new MemoryDriver(5);
  for (let i = 0; i < 8; i++) {
    await driver.set(`m3dl:test:key:${i}`, `v${i}`, 60);
  }
  assert.equal(driver.store.size, 5);
  assert.equal(await driver.get('m3dl:test:key:0'), null); // oldest evicted
  assert.equal(await driver.get('m3dl:test:key:7'), 'v7');
});

test('MemoryDriver: deleteByPrefix only removes matching keys; empty prefix is no-op', async () => {
  const driver = new MemoryDriver(50);
  await driver.set('m3dl:leaderboard:coach:c1:overall:5', 'a', 60);
  await driver.set('m3dl:leaderboard:gym:g1:overall:5', 'b', 60);
  await driver.set('m3dl:user:u1:dashboard', 'c', 60);

  await driver.deleteByPrefix('m3dl:leaderboard:coach:c1:');
  assert.equal(await driver.get('m3dl:leaderboard:coach:c1:overall:5'), null);
  assert.equal(await driver.get('m3dl:leaderboard:gym:g1:overall:5'), 'b');
  assert.equal(await driver.get('m3dl:user:u1:dashboard'), 'c');

  await driver.deleteByPrefix('');        // safe no-op
  await driver.deleteByPrefix('   ');     // safe no-op (trimmed)
  assert.equal(await driver.get('m3dl:leaderboard:gym:g1:overall:5'), 'b');
});

// ---------------------------------------------------------------------------
// 3. RedisDriver — SCAN-based prefix deletion (never KEYS)
// ---------------------------------------------------------------------------

function stubRedisDriver() {
  process.env.UPSTASH_REDIS_REST_URL = 'https://example.upstash.io';
  process.env.UPSTASH_REDIS_REST_TOKEN = 'test-token';
  const driver = new RedisDriver();
  delete process.env.UPSTASH_REDIS_REST_URL;
  delete process.env.UPSTASH_REDIS_REST_TOKEN;
  return driver;
}

test('RedisDriver: deleteByPrefix uses SCAN loop, never KEYS, keeps unrelated namespaces', async () => {
  const driver = stubRedisDriver();
  const scans = [];
  const dels = [];
  const fakeClient = {
    scan: async (cursor) => {
      scans.push(String(cursor));
      if (String(cursor) === '0') {
        // First page: matching keys + an unrelated namespace key.
        return ['42', ['m3dl:leaderboard:coach:c1:overall:5', 'm3dl:leaderboard:coach:c1:strongest:5', 'other:namespace:key']];
      }
      return ['0', ['m3dl:leaderboard:coach:c1:best_diet_compliance:50']];
    },
    del: async (...keysToDelete) => {
      dels.push(keysToDelete);
      return keysToDelete.length;
    },
    keys: async () => { throw new Error('KEYS must never be used for prefix deletion'); },
  };
  driver.client = fakeClient;

  await driver.deleteByPrefix('m3dl:leaderboard:coach:c1:');

  assert.ok(scans.length >= 2, 'SCAN loop must iterate until cursor 0');
  const deleted = dels.flat();
  assert.ok(deleted.includes('m3dl:leaderboard:coach:c1:overall:5'));
  assert.ok(deleted.includes('m3dl:leaderboard:coach:c1:strongest:5'));
  assert.ok(deleted.includes('m3dl:leaderboard:coach:c1:best_diet_compliance:50'));
  assert.ok(!deleted.includes('other:namespace:key'), 'unrelated namespace must survive');
  assert.ok(driver.available, 'stub should not change driver availability');
});

test('RedisDriver: deleteByPrefix with empty prefix is a safe no-op', async () => {
  const driver = stubRedisDriver();
  let scanCalled = false;
  driver.client = {
    scan: async () => { scanCalled = true; return ['0', []]; },
    del: async () => 0,
  };
  await driver.deleteByPrefix('');
  await driver.deleteByPrefix('   ');
  assert.equal(scanCalled, false, 'SCAN must not run for an empty prefix');
});
// ---------------------------------------------------------------------------
// 4. getOrSet — single-flight / coalescing
// ---------------------------------------------------------------------------

test('getOrSet: concurrent misses yield exactly ONE factory execution', async () => {
  const svc = freshService();
  let calls = 0;
  const build = async () => {
    calls += 1;
    await new Promise((resolve) => setTimeout(resolve, 30));
    return { value: calls };
  };

  const results = await Promise.all(
    Array.from({ length: 10 }, () => svc.getOrSet('m3dl:test:single-flight', build, 60)),
  );
  assert.equal(calls, 1, 'factory must run exactly once under concurrency');
  results.forEach((r) => assert.deepEqual(r, { value: 1 }));

  // Served from cache afterwards; factory still not re-executed.
  const again = await svc.getOrSet('m3dl:test:single-flight', build, 60);
  assert.deepEqual(again, { value: 1 });
  assert.equal(calls, 1);
});

test('getOrSet: invalidation forces a fresh factory execution', async () => {
  const svc = freshService();
  let n = 0;
  const build = async () => { n += 1; return { n }; };

  await svc.getOrSet('m3dl:test:regen', build, 60);
  await svc.delete('m3dl:test:regen'); // invalidation after a "commit"
  const second = await svc.getOrSet('m3dl:test:regen', build, 60);
  assert.deepEqual(second, { n: 2 });
  assert.equal(n, 2);
});

test('getOrSet: deleteByPrefix invalidates all variants (e.g. a whole leaderboard scope)', async () => {
  const svc = freshService();
  let n = 0;
  const build = async () => { n += 1; return n; };

  const k1 = keys.leaderboard('coach', 'c1', 'overall', 5);
  const k2 = keys.leaderboard('coach', 'c1', 'strongest', 10);
  await svc.getOrSet(k1, build, 60);
  await svc.getOrSet(k2, build, 60);
  await svc.deleteByPrefix(keys.leaderboardScopePrefix('coach', 'c1'));
  const r1 = await svc.getOrSet(k1, build, 60);
  const r2 = await svc.getOrSet(k2, build, 60);
  assert.equal(r1, 3);
  assert.equal(r2, 4);
});

test('getOrSet: factory errors propagate (cache must not mask a DB failure)', async () => {
  const svc = freshService();
  await assert.rejects(
    () => svc.getOrSet('m3dl:test:err', async () => { throw new Error('boom'); }, 60),
    /boom/,
  );
});

test('getOrSet: consecutive factory failures do not poison the single-flight table', async () => {
  const svc = freshService();
  let calls = 0;
  const build = async () => {
    calls += 1;
    if (calls === 1) throw new Error('first attempt fails');
    return calls;
  };
  await assert.rejects(() => svc.getOrSet('m3dl:test:retry', build, 60));
  const value = await svc.getOrSet('m3dl:test:retry', build, 60);
  assert.equal(value, 2);
  assert.equal(calls, 2);
});

// ---------------------------------------------------------------------------
// 5. Graceful driver failure — request continues with source of truth
// ---------------------------------------------------------------------------

test('getOrSet: driver failures degrade to a cache miss and DB factory still serves', async () => {
  const svc = freshService();
  const brokenDriver = {
    get: async () => { throw new Error('driver down'); },
    set: async () => { throw new Error('driver down'); },
    delete: async () => {},
    deleteByPrefix: async () => {},
  };
  svc.driver = brokenDriver;
  let calls = 0;
  const v = await svc.getOrSet('m3dl:test:degraded', async () => { calls += 1; return calls; }, 60);
  assert.equal(v, 1);
  assert.equal(calls, 1, 'factory (DB) executed despite broken cache driver');
});
// ---------------------------------------------------------------------------
// 6. CACHE_ENABLED=false — read bypass, write/invalidate no-op
// ---------------------------------------------------------------------------

test('CACHE_ENABLED=false: reads bypass cache, writes/invalidation are safe no-ops', async () => {
  process.env.CACHE_ENABLED = 'false';
  try {
    const svc = new CacheService();
    svc.driver = new MemoryDriver(100);
    assert.equal(svc.enabled, false);

    let n = 0;
    const build = async () => { n += 1; return n; };
    const a = await svc.getOrSet('m3dl:test:off', build, 60);
    const b = await svc.getOrSet('m3dl:test:off', build, 60);
    assert.equal(a, 1);
    assert.equal(b, 2, 'every read goes straight to the source of truth');
    assert.equal(await svc.get('m3dl:test:off'), null);

    // Writes and invalidations must not throw and must not leave any residue.
    await svc.set('m3dl:test:off', 'x', 60);
    await svc.delete('m3dl:test:off');
    await svc.deleteByPrefix('m3dl:test:');
    await svc.set('m3dl:test:off2', 'y', 60);
    assert.equal(await svc.get('m3dl:test:off2'), null);
  } finally {
    delete process.env.CACHE_ENABLED;
  }
});

// ---------------------------------------------------------------------------
// 7. Plan controller regression — legacy cache removed
// ---------------------------------------------------------------------------

test('plan.controller: legacy cache import and cache.plansKey are gone', () => {
  const source = fs.readFileSync(
    path.join(__dirname, '..', 'src', 'controllers', 'plan.controller.js'),
    'utf8',
  );
  assert.ok(!/require\(['"]\.\.\/utils\/cache['"]\)/.test(source), 'utils/cache import must be removed');
  assert.ok(!/cache\.plansKey\s*\(/.test(source), 'cache.plansKey() must be removed');
});

test('plan.controller: module loads and exposes CRUD handlers (no missing import)', async () => {
  const planController = require('../src/controllers/plan.controller');
  assert.equal(typeof planController.createPlan, 'function');
  assert.equal(typeof planController.updatePlan, 'function');
  assert.equal(typeof planController.deletePlan, 'function');
});

// ---------------------------------------------------------------------------
// 8. Migration — no backend file may import the removed utils/cache
// ---------------------------------------------------------------------------

test('no backend source file references the removed utils/cache module', () => {
  const srcDir = path.join(__dirname, '..', 'src');
  const walk = (dir) => fs.readdirSync(dir, { withFileTypes: true }).flatMap((entry) => {
    const full = path.join(dir, entry.name);
    return entry.isDirectory() ? walk(full) : [full];
  });
  const offenders = [];
  for (const file of walk(srcDir).filter((f) => f.endsWith('.js'))) {
    const content = fs.readFileSync(file, 'utf8');
    if (/require\(['"]\.\.?\/utils\/cache['"]\)/.test(content)) offenders.push(file);
  }
  assert.deepEqual(offenders, []);
});