#!/usr/bin/env node
/**
 * Multi-instance (horizontal scaling) verification — LOCAL.
 *
 * Boots:
 *   1. The mock RESP Redis (scripts/redis-mock-server.js) on 127.0.0.1:6379
 *   2. Two M3DL backend instances on ports 5050/5051 with the Socket.IO Redis
 *      adapter enabled (SOCKET_REDIS_URL=redis://127.0.0.1:6379)
 *
 * Then proves CROSS-INSTANCE broadcast: a socket connected to instance A
 * receives an event emitted on instance B — possible only when the Redis
 * adapter replaces the in-memory room registry (a single-instance server
 * would never deliver it).
 *
 * Also checks graceful degradation: an instance with an UNREACHABLE
 * SOCKET_REDIS_URL must still boot healthy (in-memory adapter fallback).
 *
 * Pre-requisite: node test/setup-load-test.js  (fixtures with live JWTs)
 *
 * Run:
 *   node test/multi-instance-test.js
 *
 * Exit codes: 0 = PASS, 1 = FAIL.
 */
const { spawn } = require('child_process');
const net = require('net');
const path = require('path');
const http = require('http');

const { io: Client } = require('socket.io-client');
const { Redis } = require('ioredis');

const ROOT = path.join(__dirname, '..');
const SERVER_ENTRY = path.join(ROOT, 'src', 'server.js');
const MOCK_ENTRY = path.join(ROOT, 'scripts', 'redis-mock-server.js');

const MOCK_PORT = 6379;
const INSTANCE_PORTS = [5050, 5051];
const DEGRADED_PORT = 5052; // instance with an unreachable Redis URL
const UNREACHABLE_REDIS = `redis://127.0.0.1:${MOCK_PORT + 1}`;

// Fresh load-test fixtures are required (Supabase JWTs expire after 1h).
const fixtures = require('./load-test-fixtures.json');
const USER_A = fixtures.users[0].userId;
const TOKEN_B = fixtures.users[1].token;
const USER_B = fixtures.users[1].userId;

const children = [];
let failures = 0;

function check(name, ok, detail) {
  console.log(`${ok ? '✅ PASS' : '❌ FAIL'}  ${name}${detail ? ` — ${detail}` : ''}`);
  if (!ok) failures += 1;
}

function logLines(childName) {
  return (chunk) => {
    const text = String(chunk).trim();
    if (text) console.log(`    [${childName}] ${text.split('\n').slice(-6).join(' | ')}`);
  };
}

function spawnNode(script, env, name) {
  const child = spawn(process.execPath, [script], {
    cwd: ROOT,
    env: { ...process.env, ...env },
    stdio: ['ignore', 'pipe', 'pipe'],
  });
  child.stdout.on('data', logLines(name));
  child.stderr.on('data', logLines(`${name}/err`));
  children.push(child);
  return child;
}

function waitForHttp(port, timeoutMs = 60_000) {
  const deadline = Date.now() + timeoutMs;
  return new Promise((resolve, reject) => {
    const attempt = () => {
      const req = http.get({ host: '127.0.0.1', port, path: '/api/health', timeout: 3000 }, (res) => {
        res.resume();
        if (res.statusCode === 200) return resolve();
        if (Date.now() > deadline) return reject(new Error(`port ${port} health=${res.statusCode}`));
        setTimeout(attempt, 1000);
      });
      req.on('error', () => {
        if (Date.now() > deadline) return reject(new Error(`port ${port} unreachable`));
        setTimeout(attempt, 1000);
      });
      req.on('timeout', () => req.destroy());
    };
    attempt();
  });
}

function waitForPort(port, timeoutMs = 15_000) {
  const deadline = Date.now() + timeoutMs;
  return new Promise((resolve, reject) => {
    const attempt = () => {
      const sock = net.connect({ host: '127.0.0.1', port }, () => { sock.destroy(); resolve(); });
      sock.on('error', () => {
        sock.destroy();
        if (Date.now() > deadline) return reject(new Error(`port ${port} never opened`));
        setTimeout(attempt, 400);
      });
    };
    attempt();
  });
}

async function waitForSockets(anyClients) {
  return Promise.all(anyClients.map((c) => new Promise((resolve, reject) => {
    const t = setTimeout(() => reject(new Error('socket connect timeout')), 15_000);
    c.on('connect', () => { clearTimeout(t); resolve(); });
    c.on('connect_error', (err) => { clearTimeout(t); reject(new Error(err.message)); });
  })));
}
async function run() {
  try {
    // 1. Mock Redis
    console.log('\n-- Step 1: start mock Redis (RESP) --');
    spawnNode(MOCK_ENTRY, {}, 'redis-mock');
    await waitForPort(MOCK_PORT, 10_000);

    const probe = new Redis(`redis://127.0.0.1:${MOCK_PORT}`, { connectTimeout: 3000 });
    const pong = await probe.ping();
    check('mock Redis answers PING', pong === 'PONG');
    await probe.set('m3dl:multi:probe', '1', 'EX', 60);
    check('mock Redis GET/SET round-trip', (await probe.get('m3dl:multi:probe')) === '1');
    probe.disconnect();

    // 2. Backend instances with the shared Socket.IO adapter
    console.log('\n-- Step 2: start instances with the Socket.IO Redis adapter --');
    for (const port of INSTANCE_PORTS) {
      spawnNode(SERVER_ENTRY, {
        PORT: String(port),
        SOCKET_REDIS_URL: `redis://127.0.0.1:${MOCK_PORT}`,
        // Small local pools: 3 test instances × 15 ≤ local PG max_connections
        // (default 100) even while another instance is under load.
        DATABASE_CONNECTION_LIMIT: '15',
      }, `server-${port}`);
    }
    await Promise.all(INSTANCE_PORTS.map((port) => waitForHttp(port, 90_000)));
    console.log('    both instances healthy');

    // 3. Cross-instance broadcast: client A -> instance 5050, client B -> 5051.
    console.log('\n-- Step 3: cross-instance Socket.IO broadcast --');
    const clientA = Client(`http://127.0.0.1:${INSTANCE_PORTS[0]}`, {
      auth: { token: fixtures.users[0].token },
      path: '/socket.io', transports: ['websocket'], reconnection: false,
    });
    const clientB = Client(`http://127.0.0.1:${INSTANCE_PORTS[1]}`, {
      auth: { token: TOKEN_B },
      path: '/socket.io', transports: ['websocket'], reconnection: false,
    });
    await waitForSockets([clientA, clientB]);
    console.log('    two authenticated sockets connected (one per instance)');

    const delivered = await new Promise((resolve) => {
      const timer = setTimeout(() => { clientB.off('typing'); resolve(false); }, 8000);
      clientB.on('typing', (payload) => {
        if (payload && payload.userId === USER_A && payload.isTyping === true) {
          clearTimeout(timer);
          resolve(true);
        }
      });
      // Emitted on instance 5050 -> must reach the recipient on 5051 via shared Redis.
      clientA.emit('typing', { receiverId: USER_B, isTyping: true });
    });
    check('broadcast across instances via Redis adapter', delivered,
      'A (5050) -> typing event -> B (5051)');
    clientA.close();
    clientB.close();

    // 4. Negative/fallback control: unreachable Redis URL -> in-memory adapter.
    console.log('\n-- Step 4: graceful degradation (unreachable Redis) --');
    spawnNode(SERVER_ENTRY, {
      PORT: String(DEGRADED_PORT),
      SOCKET_REDIS_URL: UNREACHABLE_REDIS,
      DATABASE_CONNECTION_LIMIT: '15', // keep total test pools ≤ local PG max (100)
    }, `server-${DEGRADED_PORT}`);
    await waitForPort(DEGRADED_PORT, 60_000);
    await waitForHttp(DEGRADED_PORT, 60_000);
    check('instance boots with unreachable Redis (in-memory fallback)', true);
  } catch (err) {
    console.error(`\nFATAL: ${err.message}`);
    failures += 1;
  } finally {
    for (const child of children) {
      try { child.kill('SIGTERM'); } catch { /* already dead */ }
    }
  }

  console.log('');
  if (failures) {
    console.error(`${failures} check(s) FAILED`);
    process.exit(1);
  }
  console.log('ALL CHECKS PASSED — multi-instance wiring verified');
  process.exit(0);
}

run();