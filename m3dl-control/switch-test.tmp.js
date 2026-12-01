/**
 * Verifies the Command Center master-switch middleware in the CORE backend:
 *  phase1: maintenance ON  -> /api blocked(503 MAINTENANCE) but /api/auth/* exempt
 *  phase2: killswitch ON   -> everything blocked(503 SERVICE_DISABLED)
 *  phase3: both OFF        -> normal200
 * Each phase boots a fresh core server (fresh30s switch cache) on PORT5998.
 * Run: node switch-test.tmp.js
 */
const { spawn } = require('child_process');
const http = require('http');
const path = require('path');
const fs = require('fs');

const prisma = require('../m3dl-backend/src/config/prisma');
const PORT = 5998;
const BASE = `http://127.0.0.1:${PORT}`;
const CORE = path.join(__dirname, '../m3dl-backend/src/server.js');

let failures = 0;
const check = (n, c, i) => {
  console.log(`${c ? 'PASS' : 'FAIL'} - ${n}${i ? ' | ' + i : ''}`);
  if (!c) failures++;
};

function get(p) {
  return new Promise((resolve, reject) => {
    const req = http.get(BASE + p, { timeout: 8000 }, (res) => {
      let raw = '';
      res.on('data', (c) => (raw += c));
      res.on('end', () => resolve({ status: res.statusCode, body: raw }));
    });
    req.on('error', reject);
    req.on('timeout', () => { req.destroy(new Error('timeout')); });
  });
}

async function setFlag(key, value) {
  if (value === null) {
    await prisma.appSettings.deleteMany({ where: { key } });
  } else {
    await prisma.appSettings.upsert({
      where: { key },
      create: { key, value },
      update: { value },
    });
  }
}

async function withServer(fn) {
  const child = spawn(process.execPath, [CORE], {
    env: Object.assign({}, process.env, { PORT: String(PORT), NODE_ENV: 'test', ENABLE_CONTROL_SWITCHES: '1' }),
    stdio: ['ignore', 'pipe', 'pipe'],
  });
  let log = '';
  child.stdout.on('data', (d) => (log += d));
  child.stderr.on('data', (d) => (log += d));
  try {
    // wait until it serves
    for (let i = 0; i < 30; i++) {
      await new Promise((r) => setTimeout(r, 1000));
      try { await get('/api/push/vapid-public-key'); break; } catch (e) { /* retry */ }
    }
    await fn();
  } finally {
    child.kill('SIGKILL');
    await new Promise((r) => setTimeout(r, 500));
  }
  return log;
}

(async () => {
  try {
    // ---- phase1: maintenance ON ----
    await setFlag('system.maintenance', 'on');
    await setFlag('system.maintenance.message', 'صيانة مجدولة');
    await setFlag('system.killswitch', null);
    await withServer(async () => {
      const blocked = await get('/api/push/vapid-public-key');
      check('maintenance: public api ->503 MAINTENANCE', blocked.status === 503 && blocked.body.includes('MAINTENANCE'), `status=${blocked.status}`);
      // auth endpoint must be exempt (expect a validation/405-ish reply, NOT503)
      const authStatus = await new Promise((resolve) => {
        const req = http.request({ host: '127.0.0.1', port: PORT, method: 'POST', path: '/api/auth/login', headers: { 'Content-Type': 'application/json' } }, (res) => { res.resume(); resolve(res.statusCode); });
        req.on('error', () => resolve(0));
        req.end('{}');
      });
      check('maintenance: /api/auth/* exempt (not503)', authStatus !== 503 && authStatus !== 0, `status=${authStatus}`);
    });

    // ---- phase2: killswitch ON ----
    await setFlag('system.maintenance', null);
    await setFlag('system.maintenance.message', null);
    await setFlag('system.killswitch', 'on');
    await withServer(async () => {
      const blocked = await get('/api/push/vapid-public-key');
      check('killswitch: everything ->503 SERVICE_DISABLED', blocked.status === 503 && blocked.body.includes('SERVICE_DISABLED'), `status=${blocked.status} ${blocked.body.slice(0, 80)}`);
      const authStatus = await new Promise((resolve) => {
        const req = http.request({ host: '127.0.0.1', port: PORT, method: 'POST', path: '/api/auth/login', headers: { 'Content-Type': 'application/json' } }, (res) => { res.resume(); resolve(res.statusCode); });
        req.on('error', () => resolve(0));
        req.end('{}');
      });
      check('killswitch: auth ALSO blocked', authStatus === 503, `status=${authStatus}`);
    });

    // ---- phase3: all off ----
    await setFlag('system.killswitch', null);
    await withServer(async () => {
      const okRes = await get('/api/push/vapid-public-key');
      check('all off: api normal ->200', okRes.status === 200, `status=${okRes.status}`);
    });
  } catch (e) {
    console.log('ERROR', e && e.message);
    failures++;
  } finally {
    // safety: ensure no switch left on
    await setFlag('system.maintenance', null);
    await setFlag('system.maintenance.message', null);
    await setFlag('system.killswitch', null);
    await prisma.$disconnect();
    console.log('flags cleared');
    console.log(failures === 0 ? '\nALL PASS' : `\n${failures} FAILED`);
    process.exit(failures === 0 ? 0 : 1);
  }
})();
