#!/usr/bin/env node
/**
 * Redis smoke / persistence test for the M3DL backend.
 *
 * Verifies the CacheService Redis driver (which talks to Redis via the Upstash
 * REST API) and the Socket.IO pub/sub endpoint (via ioredis):
 *
 *   1. get/set/delete round-trip through the production driver
 *   2. persistence across a "server restart" (a FRESH Redis client reader)
 *   3. PING on the Socket.IO shared adapter URL (SOCKET_REDIS_URL)
 *
 * Usage (run from the m3dl-backend directory):
 *
 *   # Round-trip through the CacheService Redis driver:
 *   CACHE_DRIVER=redis node test/redis-smoke.js roundtrip m3dl:smoke:value
 *
 *   # Persistence: write with this process, then read from a SECOND, fresh
 *   # client (simulating a server restart — the value must still exist):
 *   CACHE_DRIVER=redis node test/redis-smoke.js persist m3dl:smoke:persisted hello
 *   node test/redis-smoke.js verify m3dl:smoke:persisted
 *
 *   # Socket.IO adapter endpoint reachability (needs a REAL Redis that speaks
 *   # the wire protocol — Upstash rediss:// or local server):
 *   node test/redis-smoke.js socket "redis://localhost:6379"
 *
 * Exit codes: 0 = PASS, 1 = FAIL.
 *
 * NOTE: the Upstash REST client (@upstash/redis) is command/response only —
 * it cannot subscribe, so the Socket.IO pub/sub check uses `ioredis` against
 * SOCKET_REDIS_URL instead.
 */
const path = require('path');
const dotenv = require('dotenv');

dotenv.config({ path: path.join(__dirname, '..', '.env') });

const [mode, key, value] = process.argv.slice(2);

let failures = 0;
function check(name, ok, detail) {
  console.log(`${ok ? '✅ PASS' : '❌ FAIL'}  ${name}${detail ? ` — ${detail}` : ''}`);
  if (!ok) failures += 1;
}

function hasRestCreds() {
  return Boolean(process.env.UPSTASH_REDIS_REST_URL && process.env.UPSTASH_REDIS_REST_TOKEN);
}

function newRestClient() {
  const { Redis } = require('@upstash/redis');
  return new Redis({
    url: process.env.UPSTASH_REDIS_REST_URL,
    token: process.env.UPSTASH_REDIS_REST_TOKEN,
  });
}

/** Round-trip through CacheService's Redis driver. */
async function roundtrip() {
  const cacheService = require('../src/services/cache.service');
  check('cache driver is redis', cacheService.driverName === 'redis',
    `effectiveDriver=${cacheService.driverName} (CACHE_DRIVER=${process.env.CACHE_DRIVER || 'memory'})`);

  const val = { smoke: true, at: new Date().toISOString() };
  await cacheService.set(key, val, 60);
  const readBack = await cacheService.get(key);
  check('set → get returns same value', readBack && readBack.smoke === true, `key=${key}`);

  await cacheService.delete(key);
  const afterDel = await cacheService.get(key);
  check('delete removes the key', afterDel === null, `key=${key}`);
}

/** SET with the app's driver, then read with a FRESH client (simulated restart). */
async function persist() {
  const cacheService = require('../src/services/cache.service');
  await cacheService.set(key, value, 300);
  console.log(`[persist] wrote key=${key} value=${value} (ttl=300s)`);

  check('Upstash REST credentials present', hasRestCreds());
  const fresh = newRestClient();
  let raw;
  try {
    raw = await fresh.get(key);
  } catch (err) {
    raw = undefined;
    console.error(`[verify] REST read error: ${err.message}`);
  }
  check('value survives restart (fresh REST client read)',
    raw !== null && raw !== undefined, `fresh=${JSON.stringify(raw)}`);
}

/** Read a previously-persisted key with a fresh process (verify step). */
async function verifyPersist() {
  check('Upstash REST credentials present', hasRestCreds());
  const fresh = newRestClient();
  let raw;
  try {
    raw = await fresh.get(key);
  } catch (err) {
    console.error(`[verify] REST client error: ${err.message}`);
  }
  check('persisted value still exists after restart', raw !== null && raw !== undefined,
    `key=${key} raw=${JSON.stringify(raw)}`);
}

/** PING the Socket.IO shared-adapter Redis with ioredis (real pub/sub capable). */
async function socket() {
  // `key` carries the URL argument in this mode.
  const redisUrl = key || process.env.SOCKET_REDIS_URL;
  if (!redisUrl) {
    check('SOCKET_REDIS_URL provided', false, 'pass it as an argument or set SOCKET_REDIS_URL');
    return;
  }
  try {
    const Redis = require('ioredis');
    const client = new Redis(redisUrl, { connectTimeout: 4000 });
    const pong = await client.ping();
    check('ioredis PING through SOCKET_REDIS_URL', pong === 'PONG', `url=${redisUrl}`);
    client.disconnect();
  } catch (err) {
    check('ioredis PING through SOCKET_REDIS_URL', false, err.message);
  }
}

(async () => {
  if (mode === 'roundtrip') {
    if (!key) { console.error('usage: redis-smoke.js roundtrip <key>'); process.exit(2); }
    await roundtrip();
  } else if (mode === 'persist') {
    if (!key || !value) { console.error('usage: redis-smoke.js persist <key> <value>'); process.exit(2); }
    await persist();
  } else if (mode === 'verify') {
    if (!key) { console.error('usage: redis-smoke.js verify <key>'); process.exit(2); }
    await verifyPersist();
  } else if (mode === 'socket') {
    await socket();
  } else {
    console.error(`unknown mode "${mode}" — use roundtrip | persist | verify | socket`);
    process.exit(2);
  }

  if (failures) {
    console.error(`\n${failures} check(s) FAILED`);
    process.exit(1);
  }
  console.log('\nALL CHECKS PASSED');
})().catch((err) => {
  console.error('FATAL:', err.message);
  process.exit(1);
});