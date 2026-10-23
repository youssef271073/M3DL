// Authorized loopback-only probes. Real Express middleware/controllers, fake
// users/database/Auth/email. No application bootstrap or environment files.
const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const crypto = require('node:crypto');
const express = require('express');
const root = path.resolve(__dirname, '../src');
function load(file, imports = {}, env = {}) {
  const module = { exports: {} };
  vm.runInNewContext(fs.readFileSync(path.join(root, file), 'utf8'), {
    module, exports: module.exports, Buffer, URL, Date, setTimeout, setInterval, clearInterval,
    __dirname: path.dirname(path.join(root, file)), process: { env: { NODE_ENV: 'production', ...env } },
    console: { error() {}, warn() {}, log() {} },
    require(name) { if (Object.hasOwn(imports, name)) return imports[name]; throw Error(`Blocked import ${name}`); },
    fetch() { throw Error('Network disabled'); },
  }, { filename: file });
  return module.exports;
}
const AppError = load('utils/AppError.js');
const asyncHandler = load('middlewares/asyncHandler.js');
const response = load('utils/response.js');
const authHelpers = load('auth/auth.helpers.js');
const quietCache = new Proxy({}, { get: () => async () => {} });

function fixture() {
  const users = [
    { id: 'owner-a', supabaseId: 'auth-owner-a', email: 'owner-a@example.test', role: 'owner', ownerApproved: true },
    { id: 'trainee-a', supabaseId: 'auth-trainee-a', role: 'trainee' },
    { id: 'coach-b', supabaseId: 'auth-coach-b', email: 'coach-b@example.test', name: 'Coach B', role: 'coach', coachProfile: { id: 'profile-b', salary: 4321, gymLinks: [{ gym: { id: 'gym-b', name: 'Gym B' } }] } },
  ];
  const challenges = []; const emails = []; const changes = [];
  const matches = (row, where) => Object.entries(where).every(([key, value]) => {
    if (key === 'id' && typeof value === 'object') return row.id.startsWith(value.startsWith);
    if (key === 'expiresAt') return row[key] > value.gt;
    return row[key] === value;
  });
  const otpTable = {
    findFirst: async ({ where }) => { const row = challenges.filter(r => matches(r, where)).at(-1); return row ? { ...row } : null; },
    create: async ({ data }) => { const row = { ...data, createdAt: new Date() }; challenges.push(row); return { ...row }; },
    update: async ({ where, data }) => { const row = challenges.find(r => matches(r, where)); for (const [k,v] of Object.entries(data)) row[k] = v?.increment ? row[k] + v.increment : v; return { ...row }; },
    updateMany: async ({ where, data }) => { const rows = challenges.filter(r => matches(r, where)); rows.forEach(r => Object.assign(r, data)); return { count: rows.length }; },
    deleteMany: async ({ where }) => { const rows = challenges.filter(r => matches(r, where)); rows.forEach(r => challenges.splice(challenges.indexOf(r), 1)); return { count: rows.length }; },
  };
  const empty = { findMany: async () => [], count: async () => 0, groupBy: async () => [], findFirst: async () => null };
  const prisma = {
    user: { findUnique: async ({ where }) => users.find(u => matches(u, where)) || null,
      update: async ({ where, data }) => { const u = users.find(u => matches(u, where)); Object.assign(u, data); return u; } },
    gym: { findMany: async ({ where }) => where.ownerId === 'owner-a' ? [{ id: 'gym-a' }] : [] },
    coachProfile: { findUnique: async ({ where }) => users.find(u => u.id === where.userId)?.coachProfile,
      update: async ({ where, data }) => { const u = users.find(u => u.id === where.userId); Object.assign(u.coachProfile, data); return u.coachProfile; } },
    coachCertificate: empty, coachReview: { ...empty, aggregate: async () => ({ _avg: { rating: 0 }, _count: 0 }) },
    coachTrainee: empty, plan: empty, assignedPlan: empty, gymCoach: empty, workoutLog: empty,
    emailVerificationOtp: otpTable, $queryRaw: async () => [],
  };
  let serial = Promise.resolve();
  prisma.$transaction = work => { const run = serial.then(() => work(prisma)); serial = run.catch(() => {}); return run; };
  const authService = {
    verifySession: async token => { const user = users.find(u => token === `fixture-${u.id}`); if (!user) throw Error('Invalid token'); return { id: user.supabaseId, email_confirmed_at: 'confirmed' }; },
    adminUpdateUser: async (id, data) => changes.push({ id, passwordChanged: Boolean(data.password) }),
  };
  const identities = users.map(u => ({ id: u.supabaseId, email: u.email, email_confirmed_at: 'confirmed' }));
  const realAuth = load('auth/auth.service.js', { crypto, './supabase-admin': { auth: { admin: {
    getUserById: async id => ({ data: { user: identities.find(u => u.id === id) } }),
  } } }, '../services/cache.service': quietCache, '../utils/AppError': AppError });
  authService.getRecoveryUser = realAuth.getRecoveryUser.bind(realAuth);
  prisma.gymCoach = { ...empty, findMany: async () => [{ gymId: 'gym-b' }] };
  const scope = load('middlewares/scopeGuard.js', { '../config/prisma': prisma, '../utils/AppError': AppError,
    '../utils/logger': { info() {} }, '../utils/securityAudit': { auditLog() {} } });
  const auth = load('auth/auth.middleware.js', { '../config/prisma': prisma, './auth.service': authService, './auth.helpers': authHelpers });
  const otp = load('services/otp.service.js', { crypto, '../config/prisma': prisma, './email.service': { sendCodeEmail: async data => { emails.push(data); return { sent: true }; } } });
  const controller = load('controllers/coach-profile.controller.js', {
    '../config/prisma': prisma, '../middlewares/asyncHandler': asyncHandler, '../utils/AppError': AppError,
    '../utils/response': response, '../utils/pagination': {}, '../services/cache.service': quietCache,
    '../services/otp.service': otp,
    '../middlewares/scopeGuard': scope, '../auth/auth.service': authService,
  });
  const limiters = load('middlewares/codeSendLimiter.js');
  const app = express(); app.use(express.json({ limit: '10mb' }));
  const router = express.Router();
  const source = fs.readFileSync(path.join(root, 'routes/index.js'), 'utf8');
  const coachStart = source.indexOf("router.get('/coach/profile/:coachId'");
  const coachEnd = source.indexOf('// ================= COACH SYSTEM', coachStart);
  const recoveryStart = source.indexOf("router.post('/auth/forgot-password'");
  const recoveryEnd = source.indexOf('// Admin: manage legal content', recoveryStart);
  assert.ok(coachStart > 0 && coachEnd > coachStart && recoveryEnd > recoveryStart);
  const { otpVerifyLimiter } = load('middlewares/otpRateLimiter.js');
  const context = { router, ...auth, coachProfileController: controller, ...limiters, otpVerifyLimiter, prisma, authService,
    require(name) { if (name === '../services/otp.service') return otp; throw Error(`Blocked route import ${name}`); } };
  vm.runInNewContext(source.slice(coachStart, coachEnd) + source.slice(recoveryStart, recoveryEnd), context);
  app.use('/api', router);
  app.get('/api/test/admin', auth.authMiddleware, auth.allowRoles('super_owner'), (req,res) => res.json({ ok: true }));
  app.use(load('middlewares/errorHandler.js', { '../utils/AppError': AppError, '../utils/alert': { sendSlackAlert() {} } }));
  return { app, emails, changes, users, prisma, identities };
}

async function withServer(app, work) {
  const server = app.listen(0, '127.0.0.1');
  await new Promise(resolve => server.once('listening', resolve));
  const base = `http://127.0.0.1:${server.address().port}`;
  let requests = 0;
  const request = async (route, { method = 'GET', body, token, headers = {} } = {}) => {
    assert.ok(route.startsWith('/api/'), 'Only fixture API paths');
    assert.ok(++requests <= 50, 'Hard request budget exceeded');
    const res = await fetch(base + route, { method, headers: { 'Content-Type': 'application/json', ...(token ? { Authorization: `Bearer ${token}` } : {}), ...headers }, body: body === undefined ? undefined : JSON.stringify(body), signal: AbortSignal.timeout(3000) });
    return { status: res.status, body: await res.json() };
  };
  try { return await work(request); } finally { server.closeAllConnections(); await new Promise(resolve => server.close(resolve)); }
}

test('Unauthenticated profile read is blocked', async () => {
  await withServer(fixture().app, async request => assert.equal((await request('/api/coach/profile/coach-b')).status, 401));
});
test('Forged bearer token cannot authenticate', async () => {
  await withServer(fixture().app, async request => assert.equal((await request('/api/coach/profile/coach-b', { token: 'forged.jwt.token' })).status, 401));
});
test('Client role manipulation cannot grant super-owner privileges', async () => {
  await withServer(fixture().app, async request => assert.equal((await request('/api/test/admin?role=super_owner', { token: 'fixture-trainee-a', headers: { 'X-Role': 'super_owner' } })).status, 403));
});
test('Cross-site cookies alone cannot authorize a mutation', async () => {
  await withServer(fixture().app, async request => assert.equal((await request('/api/coach/profile/coach-b', { method: 'PUT', body: { name: 'CSRF marker' }, headers: { Cookie: 'token=fixture-owner-a', Origin: 'https://attacker.invalid' } })).status, 401));
});
test('Trainee must not see another coach salary', async () => {
  await withServer(fixture().app, async request => {
    const res = await request('/api/coach/profile/coach-b', { token: 'fixture-trainee-a' });
    assert.ok(res.status === 403 || res.body.data?.salary === undefined, 'Private salary exposed to unrelated trainee');
  });
});
test('Owner A must not mutate coach in Gym B', async () => {
  const f = fixture();
  await withServer(f.app, async request => {
    const res = await request('/api/coach/profile/coach-b', { method: 'PUT', token: 'fixture-owner-a', body: { name: 'Cross-tenant marker' } });
    assert.equal(res.status, 403, 'Cross-gym update was accepted');
  });
});
test('Owner must not bypass super-only website visibility through general update', async () => {
  await withServer(fixture().app, async request => {
    const res = await request('/api/coach/profile/coach-b', { method: 'PUT', token: 'fixture-owner-a', body: { websiteVisible: true } });
    assert.equal(res.status, 403, 'Privileged field accepted through general profile route');
  });
});
test('Changing recovery contact must not enable takeover of another Auth identity', async () => {
  const f = fixture(); const controlled = 'controlled-mailbox@example.test';
  await withServer(f.app, async request => {
    await request('/api/coach/profile/coach-b', { method: 'PUT', token: 'fixture-owner-a', body: { email: controlled } });
    await request('/api/auth/forgot-password', { method: 'POST', body: { email: controlled } });
    const mail = f.emails.find(m => m.to === controlled);
    if (mail) {
      const verified = await request('/api/auth/verify-otp', { method: 'POST', body: { email: controlled, otp: mail.code } });
      if (verified.body.data?.resetToken) await request('/api/auth/reset-password', { method: 'POST', token: verified.body.data.resetToken, body: { newPassword: 'fixture-only-password' } });
    }
    assert.equal(f.changes.some(c => c.id === 'auth-coach-b' && c.passwordChanged), false, 'Victim Auth password update reached mocked Auth service');
  });
});
test('SQL injection strings remain bound parameters in workout queries', async () => {
  const calls = [];
  const saver = load('engine/workout-saver.service.js', { '../config/prisma': { $queryRawUnsafe: async (...args) => { calls.push(args); return []; }, $executeRawUnsafe: async (...args) => { calls.push(args); return 0; } } });
  const marker = "x' OR '1'='1";
  await saver.getWorkoutPlanById(marker); await saver.getLatestWorkoutPlan(marker); await saver.deactivateOldWorkoutPlans(marker); await saver.getWorkoutPlanHistory(marker, 10);
  assert.equal(calls.length, 4);
  for (const [sql, value] of calls) { assert.ok(!sql.includes(marker)); assert.equal(value, marker); assert.ok(sql.includes('$1')); }
});

test('Same-gym owner can update profile but cannot change recovery email or visibility', async () => {
  const f = fixture(); f.prisma.gymCoach.findMany = async () => [{ gymId: 'gym-a', gym: { id: 'gym-a', name: 'Gym A' } }];
  await withServer(f.app, async request => {
    const update = body => request('/api/coach/profile/coach-b', { method: 'PUT', token: 'fixture-owner-a', body });
    assert.equal((await update({ name: 'Allowed name' })).status, 200);
    assert.equal((await update({ email: 'controlled@example.test' })).status, 403);
    assert.equal((await update({ websiteVisible: true })).status, 403);
    assert.equal(f.users.find(u => u.id === 'coach-b').email, 'coach-b@example.test');
    const privateView = await request('/api/coach/profile/coach-b', { token: 'fixture-owner-a' });
    assert.equal(privateView.status, 200);
    assert.equal(privateView.body.data.salary, 4321);
  });
});

test('Recovery refuses application-email mismatch even if profile was corrupted previously', async () => {
  const f = fixture(); f.users.find(u => u.id === 'coach-b').email = 'controlled@example.test';
  await withServer(f.app, async request => {
    assert.equal((await request('/api/auth/forgot-password', { method: 'POST', body: { email: 'controlled@example.test' } })).status, 200);
    assert.equal(f.emails.length, 0);
    assert.equal(f.changes.length, 0);
  });
});

test('Verified canonical mailbox can recover once; identity rechecked at password change', async () => {
  for (const changeIdentity of [false, true]) {
    const f = fixture();
    await withServer(f.app, async request => {
      const email = 'coach-b@example.test';
      await request('/api/auth/forgot-password', { method: 'POST', body: { email } });
      assert.equal(f.emails.length, 1);
      const verified = await request('/api/auth/verify-otp', { method: 'POST', body: { email, otp: f.emails[0].code } });
      assert.equal(verified.status, 200);
      if (changeIdentity) f.identities.find(u => u.id === 'auth-coach-b').email = 'changed@example.test';
      const reset = () => request('/api/auth/reset-password', { method: 'POST', token: verified.body.data.resetToken, body: { newPassword: 'fixture-only-password' } });
      assert.equal((await reset()).status, changeIdentity ? 400 : 200);
      assert.equal((await reset()).status, 400);
      assert.equal(f.changes.length, changeIdentity ? 0 : 1);
    });
  }
});

test('Unconfirmed Auth mailbox cannot receive password-reset capability', async () => {
  const f = fixture(); f.identities.find(u => u.id === 'auth-coach-b').email_confirmed_at = null;
  await withServer(f.app, async request => {
    await request('/api/auth/forgot-password', { method: 'POST', body: { email: 'coach-b@example.test' } });
    assert.equal(f.emails.length, 0);
  });
});

test('Real PNG avatar accepted; same bytes with HTML filename rejected', async () => {
  const upload = load('middlewares/upload.js', { multer: require('multer'), path, crypto, '../utils/AppError': AppError });
  const app = express(); app.post('/upload', upload.uploadAvatar, (req,res) => res.json({ accepted: Boolean(req.file) }));
  app.use((err,req,res,next) => res.status(400).json({ accepted: false }));
  const server = app.listen(0, '127.0.0.1'); await new Promise(resolve => server.once('listening', resolve));
  try {
    const png = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+aD1sAAAAASUVORK5CYII=', 'base64');
    for (const filename of ['avatar.png', 'avatar.html']) {
      const data = new FormData(); data.append('avatar', new Blob([png], { type: 'image/png' }), filename);
      const res = await fetch(`http://127.0.0.1:${server.address().port}/upload`, { method: 'POST', body: data, signal: AbortSignal.timeout(3000) });
      assert.equal(res.status, filename.endsWith('.png') ? 200 : 400);
      await res.arrayBuffer();
    }
  } finally { server.closeAllConnections(); await new Promise(resolve => server.close(resolve)); }
});
test('Forged image MIME must not accept executable HTML as an avatar', async () => {
  const upload = load('middlewares/upload.js', { multer: require('multer'), path, crypto, '../utils/AppError': AppError });
  const app = express(); app.post('/upload', upload.uploadAvatar, (req,res) => res.json({ accepted: Boolean(req.file) }));
  app.use((err,req,res,next) => res.status(400).json({ accepted: false }));
  const server = app.listen(0, '127.0.0.1'); await new Promise(resolve => server.once('listening', resolve));
  try {
    const data = new FormData(); data.append('avatar', new Blob(['<!doctype html><p>non-executing test marker</p>'], { type: 'image/png' }), 'marker.html');
    const res = await fetch(`http://127.0.0.1:${server.address().port}/upload`, { method: 'POST', body: data, signal: AbortSignal.timeout(3000) });
    assert.equal(res.status, 400, 'Multer trusted attacker-supplied MIME without validating content');
  } finally { server.closeAllConnections(); await new Promise(resolve => server.close(resolve)); }
});
test('Bounded pressure: configured rate limiter rejects excess and spoofed XFF', async () => {
  const { apiLimiter } = load('middlewares/rateLimiter.js', { 'express-rate-limit': require('express-rate-limit') }, { RATE_LIMIT_API_MAX: '5' });
  const app = express(); app.use('/api', apiLimiter); app.get('/api/probe', (req,res) => res.json({ ok: true }));
  await withServer(app, async request => {
    const statuses = [];
    // 12 sequential requests only; no distributed load, no resource flood.
    for (let i=0;i<12;i++) statuses.push((await request('/api/probe', { headers: { 'X-Forwarded-For': `192.0.2.${i+1}` } })).status);
    assert.equal(statuses.filter(s => s === 200).length, 5);
    assert.equal(statuses.filter(s => s === 429).length, 7);
  });
});

test('OTP-specific IP budget must not be bypassed with a spoofed forwarding header', async () => {
  const { otpVerifyLimiter } = load('middlewares/otpRateLimiter.js');
  const invoke = async headers => {
    let status = 200;
    const res = { setHeader() {}, status(n) { status = n; return this; }, json() {} };
    await otpVerifyLimiter({ ip: '127.0.0.1', headers }, res, () => {});
    return status;
  };
  for (let i=0;i<60;i++) await invoke({});
  assert.equal(await invoke({}), 429);
  assert.equal(await invoke({ 'x-forwarded-for': '192.0.2.99' }), 429, 'Attacker-supplied XFF opened a fresh budget');
});

test('Workout history request must bound attacker-controlled row limit', async () => {
  let requestedLimit;
  const generator = load('controllers/generator.controller.js', {
    '../middlewares/asyncHandler': fn => fn, '../utils/response': { success() {} }, '../utils/AppError': AppError,
    '../utils/access': { getTraineeProfileForUser: async () => ({ id: 'fixture-profile' }) }, '../config/prisma': {},
    '../engine/workout-engine.service': {}, '../engine/template-selector.service': {},
    '../engine/movement-pattern-builder.service': {}, '../engine/profile-analyzer.service': {},
    '../engine/workout-saver.service': { getWorkoutPlanHistory: async (id,limit) => { requestedLimit=limit; return []; } },
  });
  await generator.getWorkoutHistory({ user: { id: 'fixture-user' }, query: { limit: '1000000000' } }, {});
  assert.ok(requestedLimit <= 100, 'Unbounded requested limit reached persistence layer (mocked, no heavy query executed)');
});
