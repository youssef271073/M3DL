/**
 * FINAL INTEGRATION TEST - all 10 fixes + Tasks 1-5 hardening.
 * Runs against a THROWAWAY test database (m3dl_test), NOT the dev DB.
 * Usage: node scripts/final-integration-test.js
 */
process.env.NODE_ENV = 'test';
const path = require('path');
const { execSync } = require('child_process');

const TEST_DB = 'm3dl_test';
const TEST_URL = `postgresql://postgres:123456@localhost:5432/${TEST_DB}?schema=public`;
const DEFAULT_URL = 'postgresql://postgres:123456@localhost:5432/postgres?schema=public';
process.env.DATABASE_URL = TEST_URL;

const results = [];
function isTransient(e) {
  const m = ((e && e.message) || String(e));
  return /Response from the Engine was empty|Engine was empty|Query engine error/i.test(m);
}
function sleep(ms) {
  return new Promise((r) => setTimeout(r, ms));
}

/**
 * asyncHandler controllers return void and finish on a microtask; poll the mock
 * until it has captured a response (json) or an error, or the timeout elapses.
 */
async function settle(ctx, ms = 8000) {
  const start = Date.now();
  while (!ctx.getErr() && ctx.getJson() === null && Date.now() - start < ms) {
    await sleep(50);
  }
}
function test(name, fn) {
  return new Promise((resolve) => {
    const timer = setTimeout(() => {
      results.push({ name, pass: false, detail: 'TIMEOUT after 30s' });
      resolve();
    }, 30000);
    if (timer.unref) timer.unref();
    (async () => {
      let lastErr = null;
      for (let attempt = 0; attempt < 3; attempt++) {
        try {
          const detail = await fn();
          clearTimeout(timer);
          results.push({ name, pass: true, detail: detail || '' });
          return resolve();
        } catch (e) {
          lastErr = e;
          if (!isTransient(e)) break;
          await sleep(400 + attempt * 300); // engine flake backoff
        }
      }
      clearTimeout(timer);
      results.push({ name, pass: false, detail: (lastErr && lastErr.message) || String(lastErr) });
      resolve();
    })();
  });
}
function assert(cond, msg) {
  if (!cond) throw new Error('Assertion failed: ' + msg);
}

async function ensureTestDb() {
  const { PrismaClient } = require('@prisma/client');
  const admin = new PrismaClient({ log: [], datasources: { db: { url: DEFAULT_URL } } });
  try {
    try {
      await admin.$executeRawUnsafe(`DROP DATABASE IF EXISTS "${TEST_DB}" WITH (FORCE)`);
    } catch (e) {
      if (!/does not exist/i.test(e.message)) throw e;
    }
    await admin.$executeRawUnsafe(`CREATE DATABASE "${TEST_DB}"`);
    console.log(`[bootstrap] created clean database ${TEST_DB}`);
  } finally {
    await admin.$disconnect();
  }
  execSync('npx prisma db push --skip-generate --accept-data-loss', {
    cwd: path.join(__dirname, '..'),
    env: { ...process.env, DATABASE_URL: TEST_URL },
    stdio: 'pipe',
  });
}

function mkCtx(req = {}) {
  const res = { _status: 200, _json: null, headers: {} };
  res.status = function (s) { this._status = s; return this; };
  res.json = function (j) { this._json = j; return this; };
  res.setHeader = function (k, v) { this.headers[k] = v; return this; };
  let nErr = null;
  const next = (e) => { if (e) nErr = e; };
  const fullReq = { user: {}, query: {}, params: {}, body: {}, headers: {}, socket: {}, ip: '1.2.3.4', ...req };
  return {
    req: fullReq,
    res,
    next,
    getErr: () => nErr,
    getStatus: () => res._status,
    getJson: () => res._json,
  };
}

let prisma;
let SEED = {};
async function seed() {
  prisma = require('../src/config/prisma');

  const superOwner = await prisma.user.create({
    data: { name: 'Super Owner', email: 'so@test.local', password: 'x', role: 'super_owner', ownerApproved: true },
  });
  const owner1 = await prisma.user.create({
    data: { name: 'Owner A', email: 'ownerA@test.local', password: 'x', role: 'owner', ownerApproved: true },
  });
  const owner2 = await prisma.user.create({
    data: { name: 'Owner B', email: 'ownerB@test.local', password: 'x', role: 'owner', ownerApproved: true },
  });
  const gym1 = await prisma.gym.create({ data: { name: 'Gym A', code: 'GYMA1', ownerId: owner1.id } });
  const gym2 = await prisma.gym.create({ data: { name: 'Gym B', code: 'GYMB1', ownerId: owner2.id } });

  const coaches = [];
  for (let i = 1; i <= 4; i++) {
    const cu = await prisma.user.create({ data: { name: `Coach ${i}`, email: `coach${i}@test.local`, password: 'x', role: 'coach' } });
    const cp = await prisma.coachProfile.create({ data: { userId: cu.id } });
    coaches.push({ user: cu, profile: cp });
  }
  await prisma.gymCoach.create({ data: { gymId: gym1.id, coachId: coaches[0].profile.id } });
  await prisma.gymCoach.create({ data: { gymId: gym1.id, coachId: coaches[1].profile.id } });
  await prisma.gymCoach.create({ data: { gymId: gym2.id, coachId: coaches[2].profile.id } });
  await prisma.gymCoach.create({ data: { gymId: gym2.id, coachId: coaches[3].profile.id } });

  const trainees = [];
  for (let i = 1; i <= 6; i++) {
    const tu = await prisma.user.create({ data: { name: `Trainee ${i}`, email: `trainee${i}@test.local`, password: 'x', role: 'trainee' } });
    const tp = await prisma.traineeProfile.create({ data: { userId: tu.id, age: 20 + i, weightKg: 60 + i, goal: 'lose' } });
    trainees.push({ user: tu, profile: tp });
  }
  for (let i = 0; i < 3; i++) {
    await prisma.gymTrainee.create({ data: { gymId: gym1.id, traineeId: trainees[i].profile.id } });
    await prisma.coachTrainee.create({ data: { coachId: coaches[0].profile.id, traineeId: trainees[i].profile.id } });
  }
  for (let i = 3; i < 6; i++) {
    await prisma.gymTrainee.create({ data: { gymId: gym2.id, traineeId: trainees[i].profile.id } });
  }

  const pkg = await prisma.subscriptionPackage.create({ data: { name: 'Basic', months: 1, price: 500, isActive: true } });

  for (let i = 0; i < 3; i++) {
    await prisma.subscription.create({
      data: {
        traineeId: trainees[i].profile.id, packageId: pkg.id,
        startsAt: new Date(Date.now() - 60 * 864e5), endsAt: new Date(Date.now() + 30 * 864e5), isActive: true,
      },
    });
  }
  await prisma.subscription.create({
    data: {
      traineeId: trainees[3].profile.id, packageId: pkg.id,
      startsAt: new Date(Date.now() - 90 * 864e5), endsAt: new Date(Date.now() - 2 * 864e5), isActive: true,
    },
  });

  const approvedReq = await prisma.paymentRequest.create({
    data: {
      traineeId: trainees[0].profile.id, packageId: pkg.id, status: 'approved',
      amount: 500, createdAt: new Date(Date.now() - 40 * 3600e3),
    },
  });
  await prisma.subscription.create({
    data: {
      traineeId: trainees[0].profile.id, packageId: pkg.id,
      startsAt: new Date(Date.now() - 20 * 864e5), endsAt: new Date(Date.now() + 10 * 864e5),
      isActive: true, paymentRequestId: approvedReq.id,
    },
  });
  const pendingReq = await prisma.paymentRequest.create({
    data: {
      traineeId: trainees[1].profile.id, packageId: pkg.id, status: 'pending',
      amount: 500, createdAt: new Date(Date.now() - 40 * 3600e3),
    },
  });

  const conv = await prisma.conversation.create({ data: { type: 'DIRECT_CHAT' } });
  await prisma.conversationParticipant.create({ data: { conversationId: conv.id, userId: trainees[0].user.id, permission: 'WRITE' } });
  await prisma.conversationParticipant.create({ data: { conversationId: conv.id, userId: coaches[0].user.id, permission: 'WRITE' } });
  await prisma.chatMessage.create({
    data: { conversationId: conv.id, senderId: trainees[0].user.id, receiverId: coaches[0].user.id, message: 'hello' },
  });

  await prisma.notification.create({
    data: { userId: trainees[0].user.id, title: 'Hi', message: 'hello', category: 'system', priority: 'normal' },
  });

  SEED = {
    superOwner, owner1, owner2, gym1, gym2, coaches, trainees, pkg, approvedReq, pendingReq, conv,
  };
}
(async () => {
  try {
    await ensureTestDb();
    await seed();
    await new Promise((r) => setTimeout(r, 300)); // let the query engine settle
  } catch (e) {
    console.error('[bootstrap] FAILED:', e.message);
    process.exit(1);
  }

  await test('1. Chat: non-participant -> 403', async () => {
    console.log('  >> running 1');
    const { verifyParticipant } = require('../src/middlewares/chatGuard');
    const part = await verifyParticipant(SEED.conv.id, SEED.trainees[0].user.id, 'READ');
    assert(part && part.id, 'participant check should pass');
    let status = null;
    try {
      await verifyParticipant(SEED.conv.id, SEED.trainees[5].user.id, 'READ');
    } catch (e) {
      status = e.statusCode || e.status;
    }
    assert(status === 403, `expected 403, got ${status}`);
    return 'participant ok; outsider ' + status;
  });

  await test('2. Payment approval after 30h -> 200', async () => {
    const pc = require('../src/controllers/payment.controller');
    const ctx = mkCtx({ user: SEED.owner1, params: { id: SEED.pendingReq.id } });
    pc.approvePayment(ctx.req, ctx.res, ctx.next);
    await settle(ctx);
    assert(ctx.getErr() === null, 'approve error: ' + (ctx.getErr() && ctx.getErr().message));
    assert(ctx.getStatus() === 200, `expected 200, got ${ctx.getStatus()}`);
    const sub = await prisma.subscription.findFirst({ where: { paymentRequestId: SEED.pendingReq.id } });
    assert(sub && sub.isActive === true, 'subscription should be active | status=' + ctx.getStatus() + ' json=' + JSON.stringify(ctx.getJson()).slice(0, 200) + ' sub=' + JSON.stringify(sub));
    return 'HTTP ' + ctx.getStatus();
  });

  await test('3. IDOR: Owner A accessing Gym B resource -> 403', async () => {
    const { assertOwnerCanAccessTrainee } = require('../src/middlewares/scopeGuard');
    await assertOwnerCanAccessTrainee({ ownerUserId: SEED.owner1.id, role: 'owner', traineeId: SEED.trainees[0].profile.id });
    let status = null;
    try {
      await assertOwnerCanAccessTrainee({ ownerUserId: SEED.owner1.id, role: 'owner', traineeId: SEED.trainees[4].profile.id });
    } catch (e) {
      status = e.statusCode || e.status;
    }
    assert(status === 403, `expected 403, got ${status}`);
    return 'cross-gym denied ' + status;
  });

  await test('4. Duplicate payment -> same ID returned', async () => {
    const pc = require('../src/controllers/payment.controller');
    const key = `dup-key-${Date.now()}-${Math.floor(Math.random() * 1e6)}`;
    const first = mkCtx({ user: SEED.trainees[2].user, body: { packageId: SEED.pkg.id, idempotencyKey: key } });
    pc.createPaymentRequest(first.req, first.res, first.next);
    await settle(first);
    assert(first.getErr() === null, 'create error: ' + (first.getErr() && first.getErr().message));
    assert(first.getStatus() === 201, 'first should be 201 | status=' + first.getStatus() + ' json=' + JSON.stringify(first.getJson()).slice(0, 200) + ' err=' + (first.getErr() && first.getErr().message));
    const id1 = first.getJson().data.id;

    const second = mkCtx({ user: SEED.trainees[2].user, body: { packageId: SEED.pkg.id, idempotencyKey: key } });
    pc.createPaymentRequest(second.req, second.res, second.next);
    await settle(second);
    assert(second.getErr() === null, 'dup error: ' + (second.getErr() && second.getErr().message));
    const id2 = second.getJson().data.id;
    assert(second.getStatus() === 200, 'duplicate should be 200');
    assert(id1 === id2, 'expected same ID');
    return `first=201, duplicate=${second.getStatus()}, same id=${id1 === id2}`;
  });

  await test('5. OTP 6th attempt -> 429 with Retry-After 30', async () => {
    const { otpVerifyLimiter } = require('../src/middlewares/otpRateLimiter');
    let last = null;
    // otpVerifyLimiter is a synchronous middleware: on success it calls next(),
    // on the 429 path it sends the HTTP response directly (never calling next).
    for (let i = 0; i < 6; i++) {
      const ctx = mkCtx({ ip: '10.0.0.9' });
      ctx.req.socket = { remoteAddress: '10.0.0.9' };
      let calledNext = false;
      otpVerifyLimiter(ctx.req, ctx.res, () => { calledNext = true; });
      last = ctx;
      if (ctx.getStatus() === 429) break;
      if (!calledNext) throw new Error('OTP limiter neither forwarded nor rejected');
    }
    assert(last.getStatus() === 429, `expected 429, got ${last.getStatus()}`);
    assert(last.res.headers['Retry-After'] === '30', `Retry-After expected 30, got ${last.res.headers['Retry-After']}`);
    return `HTTP 429, Retry-After=${last.res.headers['Retry-After']}`;
  });
await test('6+12. Expired subscription deactivated + stale DB lock cleared', async () => {
    const scheduler = require('../src/services/scheduler.service');
    await prisma.appSettings.upsert({
      where: { key: 'lock_expired_subscription_check' },
      update: { value: new Date(Date.now() - 3 * 3600e3).toISOString() },
      create: { key: 'lock_expired_subscription_check', value: new Date(Date.now() - 3 * 3600e3).toISOString() },
    });

    const cleared = await scheduler.recoverStaleLocks();
    assert(cleared >= 1, `expected >=1 stale lock cleared, got ${cleared}`);

    await scheduler.processExpiredSubscriptions();
    const expired = await prisma.subscription.findFirst({
      where: { traineeId: SEED.trainees[3].profile.id },
      orderBy: { createdAt: 'desc' },
    });
    assert(expired && expired.isActive === false, 'expired subscription should be deactivated');
    const fresh = await prisma.subscription.findFirst({ where: { traineeId: SEED.trainees[0].profile.id, isActive: true } });
    assert(fresh && fresh.isActive === true, 'active subscription must remain active');
    return `cleared=${cleared}, expired isActive=${expired.isActive}`;
  });

  await test('7. Notification XSS: <script> in senderName -> stripped', async () => {
    const ns = require('../src/services/notification.service');
    const out = ns.sanitizeSenderName('<script>alert(1)</script>Coach Bob');
    assert(!/<[^>]*>/i.test(out), 'no HTML tags may remain');
    assert(!out.includes('script'), 'script keyword must not appear');
    return JSON.stringify(out);
  });

  await test('8. Soft-delete sets deletedAt, restore clears it', async () => {
    const tm = require('../src/controllers/trainee-module.controller');
    const target = SEED.trainees[5];
    const delCtx = mkCtx({ user: SEED.superOwner, params: { id: target.user.id }, body: {} });
    tm.softDeleteTrainee(delCtx.req, delCtx.res, delCtx.next);
    await settle(delCtx);
    assert(delCtx.getErr() === null, 'soft delete errored: ' + (delCtx.getErr() && delCtx.getErr().message));
    const afterDel = await prisma.user.findUnique({ where: { id: target.user.id } });
    assert(afterDel.deletedAt !== null, 'deletedAt should be set');

    const resCtx = mkCtx({
      user: SEED.superOwner,
      params: { id: target.user.id },
      body: { gymId: SEED.gym2.id, coachId: SEED.coaches[2].profile.id },
    });
    tm.restoreDeletedTrainee(resCtx.req, resCtx.res, resCtx.next);
    await settle(resCtx);
    assert(resCtx.getErr() === null, 'restore error: ' + (resCtx.getErr() && resCtx.getErr().message));
    const afterRes = await prisma.user.findUnique({ where: { id: target.user.id } });
    assert(afterRes.deletedAt === null, 'deletedAt should be cleared on restore');
    return 'set=' + !!afterDel.deletedAt + ' cleared=' + (afterRes.deletedAt === null);
  });

  await test('9. Pagination: limit=999999 clamped to 200 + envelope has pagination', async () => {
    const { parsePagination } = require('../src/utils/pagination');
    const p = parsePagination({ limit: '999999', page: '2' });
    assert(p.limit === 200, `limit should clamp to 200, got ${p.limit}`);
    assert(p.page === 2 && p.skip === 200, `page/skip wrong: ${p.page}/${p.skip}`);

    const { success } = require('../src/utils/response');
    const res = { _json: null };
    res.status = function (s) { this._s = s; return this; };
    res.json = function (j) { this._json = j; return this; };
    success(res, [], 'ok', 200, { page: 1, limit: 200, total: 250 });
    assert(res._json && res._json.pagination, 'response must include pagination');
    assert(res._json.pagination.hasMore === true, 'hasMore should be true for 250 total');
    assert(res._json.pagination.limit === 200, 'limit 200 in pagination');

    const dc = require('../src/controllers/discount.controller');
    const ctx2 = mkCtx({ user: SEED.superOwner, query: { limit: '999999' } });
    dc.getCampaigns(ctx2.req, ctx2.res, ctx2.next);
    await settle(ctx2);
    assert(ctx2.getErr() === null, 'campaigns error: ' + (ctx2.getErr() && ctx2.getErr().message));
    assert(ctx2.getJson() && ctx2.getJson().pagination, 'discount campaigns must include pagination | status=' + ctx2.getStatus() + ' json=' + JSON.stringify(ctx2.getJson()).slice(0, 250) + ' err=' + (ctx2.getErr() && ctx2.getErr().message));
    assert(ctx2.getJson().pagination.limit === 200, 'campaign limit clamped');
    return `clamped=${p.limit}, hasMore=${res._json.pagination.hasMore}`;
  });
await test('10. Upload: .exe (application/x-msdownload) -> 400', async () => {
    const { uploadFileFilter } = require('../src/middlewares/upload');
    const file = { mimetype: 'application/x-msdownload', originalname: 'evil.exe' };
    const outcome = await new Promise((resolve) => {
      uploadFileFilter({}, file, (err, ok) => resolve({ err, ok }));
    });
    assert(outcome.err, 'expected an error for .exe');
    assert(outcome.err.statusCode === 400, `expected 400, got ${outcome.err.statusCode}`);
    return '400 INVALID_FILE_TYPE';
  });

  await test('11. Notification relative URL: /admin -> 400, /dashboard OK, query/fragment/traversal rejected', async () => {
    const ns = require('../src/services/notification.service');
    assert(ns.validateActionUrl('/dashboard') === '/dashboard', '/dashboard should be allowed');
    let status;
    try { ns.validateActionUrl('/admin'); } catch (e) { status = e.statusCode || e.status; }
    assert(status === 400, `/admin should be 400, got ${status}`);
    status = null;
    try { ns.validateActionUrl('/dashboard?userId=123'); } catch (e) { status = e.statusCode || e.status; }
    assert(status === 400, `/dashboard?x should be 400, got ${status}`);
    status = null;
    try { ns.validateActionUrl('/dashboard#section'); } catch (e) { status = e.statusCode || e.status; }
    assert(status === 400, `/dashboard# should be 400, got ${status}`);
    status = null;
    try { ns.validateActionUrl('/../../etc/passwd'); } catch (e) { status = e.statusCode || e.status; }
    assert(status === 400, `traversal should be 400, got ${status}`);
    return 'whitelist + 4 rejections pass';
  });

  // ---------------------------------------------------------------- report
  const pass = results.filter((r) => r.pass).length;
  console.log('\n================ INTEGRATION TEST REPORT ================');
  results.forEach((r) => {
    console.log(`  [${r.pass ? 'PASS' : 'FAIL'}] ${r.name}${r.detail ? '  ->  ' + String(r.detail).replace(/\s+/g, ' ').slice(0, 160) : ''}`);
  });
  console.log('========================================================');
  console.log(`Total: ${results.length} | Passed: ${pass} | Failed: ${results.length - pass}`);
  console.log(`Test database: ${TEST_DB}`);

  await prisma.$disconnect();
  process.exitCode = pass === results.length ? 0 : 1;
})().then(() => {
  setTimeout(() => {}, 100); // let stdout flush before the process ends
});
