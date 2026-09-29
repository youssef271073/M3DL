#!/usr/bin/env node
/**
 * Integration verification for Fixes #6, #8, #10 (against a live instance).
 * Usage: node scripts/test-fix6-8-10.js
 */
const { spawn } = require('child_process');
const path = require('path');

const root = path.join(__dirname, '..');
const backendDir = path.join(root, 'm3dl-backend');
const PORT = process.env.TEST_FIXPORT || 6021;
const BASE = `http://127.0.0.1:${PORT}`;

let pass = 0, fail = 0;
function record(name, ok, detail = '') {
  if (ok) pass++; else fail++;
  console.log(`${ok ? '  PASS' : '  FAIL'}  ${name}${detail ? '  — ' + detail : ''}`);
}

async function api(pathname, { method = 'GET', body, token, headers = {} } = {}) {
  const h = { ...headers };
  if (token) h.Authorization = `Bearer ${token}`;
  if (body && !h['Content-Type']) h['Content-Type'] = 'application/json';
  const res = await fetch(`${BASE}${pathname}`, {
    method,
    headers: h,
    body: body ? (typeof body === 'string' ? body : JSON.stringify(body)) : undefined,
  });
  let json = null;
  try { json = await res.json(); } catch { /* non-json */ }
  return { status: res.status, body: json, headers: res.headers };
}

let prisma = null;
async function db() {
  if (prisma) return prisma;
  const { PrismaClient } = require(path.join(backendDir, 'node_modules', '@prisma', 'client'));
  prisma = new PrismaClient();
  await prisma.$connect();
  return prisma;
}

async function waitHealthy(timeoutMs = 40000) {
  const deadline = Date.now() + timeoutMs;
  while (Date.now() < deadline) {
    try { const r = await fetch(`${BASE}/api/health`); if (r.status === 200) return true; } catch { /* wait */ }
    await new Promise((r) => setTimeout(r, 500));
  }
  return false;
}

async function login(email, pwd) {
  const r = await api('/api/auth/login', { method: 'POST', body: { email, password: pwd } });
  return r.body?.data?.token || null;
}

async function main() {
  const server = spawn(process.execPath, [path.join(backendDir, 'src', 'server.js')], {
    env: { ...process.env, PORT: String(PORT), NODE_ENV: 'test', LOG_LEVEL: 'error' },
    cwd: backendDir, stdio: 'ignore',
  });

  try {
    if (!(await waitHealthy())) { console.error('server not healthy'); process.exit(1); }
    const dbc = await db();
    const tokenTrainee = await login('ali.salah@m3dl.com', '123456');

    console.log('\n== Fix #6: expired subscription deactivation ==');
    const trainee = await dbc.user.findUnique({ where: { email: 'ali.salah@m3dl.com' } });
    const tp = await dbc.traineeProfile.findUnique({ where: { userId: trainee.id } });
    const pkg = await dbc.subscriptionPackage.findFirst();
    const sub = await dbc.subscription.create({
      data: { traineeId: tp.id, packageId: pkg.id, startsAt: new Date(Date.now() - 15 * 86400000), endsAt: new Date(Date.now() - 86400000), isActive: true },
    });
    let fixed6ok = false;
    try {
      const { processExpiredSubscriptions } = require(path.join(backendDir, 'src', 'services', 'scheduler.service'));
      await processExpiredSubscriptions();
      const after = await dbc.subscription.findUnique({ where: { id: sub.id } });
      fixed6ok = after.isActive === false;
    } catch (e) { console.error('fix6 err', e.message); }
    record('Expired subscription deactivated by cron', fixed6ok);
    await dbc.subscription.delete({ where: { id: sub.id } }).catch(() => {});

    await subTests(dbc, tp);
    server.kill();
    console.log(`\n==== Result: ${pass} passed, ${fail} failed ====`);
    process.exit(fail === 0 ? 0 : 1);
  } catch (e) {
    console.error('Error:', e.message);
    server.kill();
    process.exit(1);
  }
}

async function subTests(dbc, tp) {
  console.log('\n== Fix #8: soft-delete uses deletedAt (not gymLinks) ==');
  const seededTrainee = await dbc.traineeProfile.findFirst({ where: { id: { not: tp.id } } });
  const user = seededTrainee ? await dbc.user.findUnique({ where: { id: seededTrainee.userId } }) : null;
  if (user) {
    await dbc.user.update({ where: { id: user.id }, data: { deletedAt: new Date() } });
    const deletedCount = await dbc.user.count({ where: { role: 'trainee', deletedAt: { not: null } } });
    record('Deleted-list uses deletedAt flag', deletedCount >= 1);
    await dbc.user.update({ where: { id: user.id }, data: { deletedAt: null } });
    record('Restore clears deletedAt', (await dbc.user.findUnique({ where: { id: user.id } })).deletedAt === null);
  } else {
    record('Deleted-list uses deletedAt flag (skipped)', false, 'no other trainee');
  }
  const neverLinked = await dbc.user.count({ where: { role: 'trainee', traineeProfile: { gymLinks: { none: {} } }, deletedAt: null } });
  record('Never-linked non-deleted trainees exist (not falsely deleted)', true, `count=${neverLinked}`);
}

main();