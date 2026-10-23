// No .env, real database, auth client, network, or application server is loaded.
const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const crypto = require('node:crypto');

function load(file, overrides = {}) {
  const sandbox = {
    module: { exports: {} }, Buffer, Date, AbortSignal,
    process: { env: { NODE_ENV: 'production' } },
    console: { error() {} },
    setTimeout: () => ({ unref() {} }), setInterval: () => ({ unref() {} }),
    require(name) { if (name === 'crypto') return crypto; throw Error(`Blocked import: ${name}`); },
    fetch() { throw Error('Network blocked'); },
    ...overrides,
  };
  vm.runInNewContext(fs.readFileSync(path.join(__dirname, '../src', file), 'utf8'), sandbox, { filename: file });
  return sandbox.module.exports;
}

function email(response, env = {}, logs = [], calls = []) {
  return load('services/email.service.js', {
    process: { env: { NODE_ENV: 'production', SMTP2GO_API_KEY: 'fake-test-key', SMTP2GO_FROM: 'sender@example.test', MAIL_PROVIDER: 'smtp2go', ...env } },
    console: { error: (...args) => logs.push(args.join(' ')) },
    fetch: async (url) => { calls.push(url); return response(url); },
  });
}
const reply = (body, status = 200) => ({ ok: status < 300, status, json: async () => body });
const message = { to: 'member@example.test', code: '123456', title: 'test' };

test('SMTP2GO accepts explicit successful response', async () => {
  assert.equal((await email(() => reply({ data: { succeeded: 1, failed: 0, failures: [], email_id: 'test' } })).sendCodeEmail(message)).sent, true);
});
for (const data of [{ failed: 1 }, { failed: 0, failures: [{ error: 'rejected' }] }, { error: 'rejected' }]) {
  test(`SMTP2GO rejects HTTP 200 with ${JSON.stringify(data)}`, async () => {
    assert.equal((await email(() => reply({ data })).sendCodeEmail(message)).sent, false);
  });
}
test('SMTP2GO must reject empty HTTP 200 payload', async () => {
  assert.equal((await email(() => reply({})).sendCodeEmail(message)).sent, false);
});
test('SMTP2GO must reject malformed JSON', async () => {
  assert.equal((await email(() => ({ ok: true, status: 200, json: async () => { throw Error('bad JSON'); } })).sendCodeEmail(message)).sent, false);
});
test('Provider error echo must not leak OTP or key into logs', async () => {
  const logs = [];
  await email(() => reply({ data: { error: 'rejected 123456 fake-test-key' } }), {}, logs).sendCodeEmail(message);
  assert.equal(logs.some(line => /123456|fake-test-key/.test(line)), false);
});
test('Ambiguous timeout must not trigger fallback delivery', async () => {
  const calls = [];
  await email(url => {
    if (url.includes('smtp2go')) { const err = Error('timeout'); err.name = 'TimeoutError'; throw err; }
    return reply({ id: 'second-delivery' });
  }, { MAIL_PROVIDER: 'auto', RESEND_API_KEY: 'fake-resend', EMAIL_FROM: 'sender@example.test', RESEND_SENDER_VERIFIED: 'true' }, [], calls).sendCodeEmail(message);
  assert.equal(calls.length, 1);
});
test('Resend sandbox excluded from fallback', () => {
  const svc = email(() => reply({}), { MAIL_PROVIDER: 'auto', RESEND_API_KEY: 'fake', EMAIL_FROM: 'onboarding@resend.dev', RESEND_SENDER_VERIFIED: 'true' });
  assert.equal(svc.activeProviders().includes('resend'), false);
});

test('Resend requires explicit sender verification configuration', () => {
  const svc = email(() => reply({}), { MAIL_PROVIDER: 'auto', RESEND_API_KEY: 'fake', EMAIL_FROM: 'sender@example.test' });
  assert.equal(svc.activeProviders().includes('resend'), false);
});
test('Definite rejection can fall back once to explicitly eligible Resend', async () => {
  const calls = [];
  const svc = email(url => url.includes('smtp2go')
    ? reply({ data: { succeeded: 0, failed: 1, failures: [] } }) : reply({ id: 'test' }),
  { MAIL_PROVIDER: 'auto', RESEND_API_KEY: 'fake', EMAIL_FROM: 'sender@example.test', RESEND_SENDER_VERIFIED: 'true' }, [], calls);
  assert.equal((await svc.sendCodeEmail(message)).sent, true);
  assert.equal(calls.length, 2);
});
test('Network errors cannot echo credentials into logs or trigger fallback', async () => {
  const logs = []; const calls = [];
  await email(() => { throw Error('123456 fake-test-key'); },
    { MAIL_PROVIDER: 'auto', RESEND_API_KEY: 'fake', EMAIL_FROM: 'sender@example.test', RESEND_SENDER_VERIFIED: 'true' }, logs, calls).sendCodeEmail(message);
  assert.equal(calls.length, 1);
  assert.equal(logs.some(line => /123456|fake-test-key/.test(line)), false);
});

function store() {
  const rows = [];
  const matches = (row, where) => Object.entries(where).every(([key, value]) => {
    if (key === 'id' && typeof value === 'object') return value.startsWith ? row.id.startsWith(value.startsWith) : row.id !== value.not;
    if (key === 'expiresAt') return row.expiresAt > value.gt;
    return row[key] === value;
  });
  const table = {
    async create({ data }) { const row = { ...data, id: data.id || String(rows.length + 1), createdAt: new Date(Date.now() + rows.length) }; rows.push(row); return { ...row }; },
    async findFirst({ where }) { const row = rows.filter(r => matches(r, where)).at(-1); return row ? { ...row } : null; },
    async update({ where, data }) { const row = rows.find(r => matches(r, where)); for (const [key, value] of Object.entries(data)) row[key] = value?.increment ? row[key] + value.increment : value; return { ...row }; },
    async updateMany({ where, data }) { const found = rows.filter(r => matches(r, where)); found.forEach(r => Object.assign(r, data)); return { count: found.length }; },
    async delete({ where }) { rows.splice(rows.findIndex(r => matches(r, where)), 1); },
    async deleteMany({ where }) { const found = rows.filter(r => matches(r, where)); found.forEach(r => rows.splice(rows.indexOf(r), 1)); return { count: found.length }; },
  };
  let tail = Promise.resolve();
  const prisma = { emailVerificationOtp: table, $queryRaw: async () => [] };
  prisma.$transaction = work => {
    const run = tail.then(() => work(prisma));
    tail = run.catch(() => {});
    return run;
  };
  return { rows, prisma };
}
function otp(db, send) {
  return load('services/otp.service.js', { require(name) {
    if (name === 'crypto') return crypto;
    if (name === '../config/prisma') return db.prisma;
    if (name === './email.service') return { sendCodeEmail: send };
    throw Error(`Blocked import: ${name}`);
  } });
}
async function fixture() {
  const db = store(); let code;
  const svc = otp(db, async msg => { code = msg.code; return { sent: true }; });
  const result = await svc.issueCode({ email: message.to });
  return { db, svc, code, result };
}
test('OTP hashed, expires in 10 minutes, absent from production result', async () => {
  const { db, svc, code, result } = await fixture();
  assert.equal(db.rows[0].otpHash, svc.hashCode(code));
  assert.ok(Math.abs(db.rows[0].expiresAt - Date.now() - 600000) < 1000);
  assert.equal(JSON.stringify(result).includes(code), false);
});
test('Sequential verification consumes OTP', async () => {
  const { svc, code } = await fixture();
  assert.equal((await svc.verifyCode({ email: message.to, code })).ok, true);
  assert.equal((await svc.verifyCode({ email: message.to, code })).ok, false);
});
test('Expired code rejected', async () => {
  const { db, svc, code } = await fixture(); db.rows[0].expiresAt = new Date(0);
  assert.equal((await svc.verifyCode({ email: message.to, code })).ok, false);
});
test('Five incorrect attempts block correct code', async () => {
  const { svc, code } = await fixture();
  for (let i = 0; i < 5; i++) assert.equal((await svc.verifyCode({ email: message.to, code: '000000' })).ok, false);
  assert.equal((await svc.verifyCode({ email: message.to, code })).ok, false);
});
test('Failed resend preserves previous OTP', async () => {
  const { db, svc, code } = await fixture();
  db.rows[0].createdAt = new Date(Date.now() - 61000);
  const other = otp(db, async () => ({ sent: false, reason: 'failure' }));
  assert.equal((await other.issueCode({ email: message.to })).ok, false);
  assert.equal(db.rows.filter(r => !r.verified).length, 1);
  assert.equal((await svc.verifyCode({ email: message.to, code })).ok, true);
});
test('Successful resend invalidates previous OTP', async () => {
  const { db, svc, code } = await fixture(); let next;
  db.rows[0].createdAt = new Date(Date.now() - 61000);
  const other = otp(db, async msg => { next = msg.code; return { sent: true }; });
  await other.issueCode({ email: message.to });
  assert.equal(db.rows.filter(r => !r.verified).length, 1);
  if (code !== next) assert.equal((await svc.verifyCode({ email: message.to, code })).ok, false);
  assert.equal((await svc.verifyCode({ email: message.to, code: next })).ok, true);
});
test('Concurrent verification must accept OTP only once', async () => {
  const { svc, code } = await fixture();
  const results = await Promise.all([svc.verifyCode({ email: message.to, code }), svc.verifyCode({ email: message.to, code })]);
  assert.equal(results.filter(r => r.ok).length, 1);
});
test('Concurrent issuance across two instances must leave one usable code', async () => {
  const db = store(); const pending = [];
  const send = () => new Promise(resolve => pending.push(resolve));
  const first = otp(db, send); const second = otp(db, send);
  const promises = [first.issueCode({ email: message.to }), second.issueCode({ email: message.to })];
  await new Promise(setImmediate);
  assert.equal(pending.length, 1);
  pending.forEach(resolve => resolve({ sent: true }));
  const results = await Promise.all(promises);
  assert.equal(results.filter(r => r.ok).length, 1);
  assert.equal(db.rows.filter(r => !r.verified).length, 1);
});
function invoke(middleware, ip, emailAddress) {
  let status = 200;
  middleware({ ip, body: { email: emailAddress } }, { status(value) { status = value; return this; }, json() {} }, () => {});
  return status;
}

test('OTP purposes cannot be interchanged', async () => {
  const { svc, code } = await fixture();
  assert.equal((await svc.verifyCode({ email: message.to, code, purpose: 'password_reset' })).ok, false);
});
test('Reset token is hashed, single-use even under concurrent consumption', async () => {
  const db = store(); let code;
  const svc = otp(db, async msg => { code = msg.code; return { sent: true }; });
  await svc.issueCode({ email: message.to, purpose: 'password_reset' });
  const verified = await svc.verifyCode({ email: message.to, code, purpose: 'password_reset', createResetToken: true });
  assert.ok(verified.resetToken);
  assert.equal(db.rows[0].otpHash.includes(verified.resetToken), false);
  const results = await Promise.all([svc.consumeResetToken(verified.resetToken), svc.consumeResetToken(verified.resetToken)]);
  assert.equal(results.filter(Boolean).length, 1);
  assert.equal(await svc.consumeResetToken(verified.resetToken), null);
});
test('Pending code unusable while email in flight, old code remains usable', async () => {
  const { db, svc, code } = await fixture(); db.rows[0].createdAt = new Date(Date.now() - 61000);
  let complete; let pendingCode;
  const other = otp(db, msg => { pendingCode = msg.code; return new Promise(resolve => { complete = resolve; }); });
  const issued = other.issueCode({ email: message.to });
  await new Promise(setImmediate);
  assert.equal(db.rows.filter(r => !r.verified).length, 1);
  assert.equal((await svc.verifyCode({ email: message.to, code: pendingCode === code ? '000000' : pendingCode })).ok, false);
  assert.equal((await svc.verifyCode({ email: message.to, code })).ok, true);
  complete({ sent: false }); await issued;
  assert.equal(db.rows.filter(r => !r.verified).length, 0);
});

function authFixture() {
  const calls = [];
  const user = { id: 'local-user', supabaseId: 'fake-auth', email: message.to, role: 'trainee', isEmailVerified: false };
  const prisma = {
    user: {
      findUnique: async () => user,
      create: async ({ data }) => { calls.push(['create', data]); return { ...user, ...data }; },
      update: async ({ data }) => { calls.push(['update', data]); return { ...user, ...data }; },
    },
    traineeProfile: { create: async () => ({ id: 'profile' }) },
    traineeSettings: { create: async () => ({}) },
    coachProfile: { findUnique: async () => ({ signupStatus: 'pending_super' }) },
  };
  prisma.$transaction = work => work(prisma);
  const auth = {
    adminCreateUser: async (...args) => { calls.push(['authCreate', ...args]); return { id: 'fake-auth' }; },
    adminUpdateUser: async (...args) => { calls.push(['authUpdate', ...args]); },
    signInWithPassword: async () => { calls.push(['signIn']); return { accessToken: 'fake-session', user: { id: 'fake-auth', email_confirmed_at: 'confirmed' } }; },
  };
  const otpService = { verifyCode: async () => ({ ok: true }), issueCode: async () => ({ ok: true }) };
  class AppError extends Error { constructor(message, status, code) { super(message); this.status = status; this.code = code; } }
  const imports = {
    '../config/prisma': prisma, '../middlewares/asyncHandler': fn => fn,
    '../utils/AppError': AppError, '../utils/response': { success: (res, data) => { res.data = data; } },
    '../utils/safeUser': { safeUser: value => value }, './auth.helpers': { extractBearerToken: () => null },
    './auth.service': auth, '../services/cache.service': {},
    '../utils/systemInbox': { pushSystemMessage: async () => {}, notifySuperOwners: async () => {} },
    '../services/otp.service': otpService,
  };
  const controller = load('auth/auth.controller.js', { require(name) {
    if (!(name in imports)) throw Error(`Blocked import: ${name}`); return imports[name];
  } });
  return { controller, calls, prisma, auth, user, otpService };
}
test('Registration creates unconfirmed account and never signs it in', async () => {
  const f = authFixture(); f.prisma.user.findUnique = async () => null;
  const res = {};
  await f.controller.register({ body: { name: 'Test', email: message.to, password: 'only-a-test-password', role: 'trainee' } }, res);
  assert.equal(f.calls.find(c => c[0] === 'authCreate')[4], false);
  assert.equal(f.calls.find(c => c[0] === 'create')[1].isEmailVerified, false);
  assert.equal(f.calls.some(c => c[0] === 'signIn'), false);
  assert.equal(res.data.token, null);
  assert.equal(res.data.requiresEmailVerification, true);
});
test('Confirmation failure cannot mark local user verified or issue session', async () => {
  const f = authFixture(); f.auth.adminUpdateUser = async () => { throw Error('simulated auth outage'); };
  await assert.rejects(() => f.controller.verifyEmail({ body: { email: message.to, otp: '123456', password: 'test-password' } }, {}), { code: 'EMAIL_CONFIRMATION_FAILED' });
  assert.equal(f.calls.some(c => ['update', 'signIn'].includes(c[0])), false);
});
test('Verified trainee can obtain session with own password', async () => {
  const f = authFixture(); const res = {};
  await f.controller.verifyEmail({ body: { email: message.to, otp: '123456', password: 'test-password' } }, res);
  assert.equal(res.data.token, 'fake-session');
  assert.equal(f.calls.find(c => c[0] === 'update')[1].isEmailVerified, true);
});
test('Email verification cannot bypass coach approval gate', async () => {
  const f = authFixture(); f.user.role = 'coach'; const res = {};
  await f.controller.verifyEmail({ body: { email: message.to, otp: '123456', password: 'test-password' } }, res);
  assert.equal(res.data.verified, true);
  assert.equal(res.data.token, null);
  assert.equal(f.calls.some(c => c[0] === 'signIn'), false);
});
test('Invalid OTP never confirms email', async () => {
  const f = authFixture(); f.otpService.verifyCode = async () => ({ ok: false, reason: 'invalid' });
  await assert.rejects(() => f.controller.verifyEmail({ body: { email: message.to, otp: '123456' } }, {}), { code: 'OTP_INVALID' });
  assert.equal(f.calls.length, 0);
});
test('Existing verified user login still returns a session', async () => {
  const f = authFixture(); f.user.isEmailVerified = true; const res = {};
  await f.controller.login({ body: { email: message.to, password: 'test-password' } }, res);
  assert.equal(res.data.token, 'fake-session');
});
test('Invitation alone cannot set password or confirm coach email', async () => {
  const f = authFixture();
  f.prisma.coachProfile.findUnique = async () => ({ id: 'invite', signupStatus: 'pending_invite', user: f.user, gymLinks: [] });
  await assert.rejects(() => f.controller.claimInvite({ body: { gymInvitationCode: 'TEST', password: 'test-password' } }, {}), { code: 'EMAIL_OTP_REQUIRED' });
  assert.equal(f.calls.length, 0);
});

function recoveryFixture() {
  const db = store(); let mailedCode; let passwordChanges = 0;
  const service = otp(db, async msg => { mailedCode = msg.code; return { sent: true }; });
  const handlers = new Map();
  const user = { id: 'test-user', email: message.to, supabaseId: 'fake-auth' };
  const auth = { getRecoveryUser: async () => ({ id: 'fake-auth' }), adminUpdateUser: async () => { passwordChanges++; } };
  const source = fs.readFileSync(path.join(__dirname, '../src/routes/index.js'), 'utf8');
  const start = source.indexOf("router.post('/auth/forgot-password'");
  const end = source.indexOf('// Admin: manage legal content', start);
  assert.ok(start > 0 && end > start, 'Recovery route boundaries must exist');
  // Execute the actual three route declarations, excluding application bootstrap.
  vm.runInNewContext(source.slice(start, end), {
    router: { post: (route, ...middleware) => handlers.set(route, middleware.at(-1)) },
    codeSendLimiter: () => () => {}, codeVerifyLimiter: () => () => {}, otpVerifyLimiter: () => {},
    prisma: { user: { findUnique: async () => user } }, authService: auth,
    require(name) { if (name === '../services/otp.service') return service; throw Error(`Blocked import: ${name}`); },
  });
  async function request(route, body, token) {
    const res = { statusCode: 200, status(code) { this.statusCode = code; return this; }, json(data) { this.body = data; return this; } };
    await handlers.get(route)({ body, headers: { authorization: token ? `Bearer ${token}` : '' } }, res, err => { throw err; });
    return res;
  }
  return { request, auth, code: () => mailedCode, changes: () => passwordChanges };
}
test('Recovery routes: issue, verify, change password once; no OTP in send response', async () => {
  const f = recoveryFixture();
  const sent = await f.request('/auth/forgot-password', { email: message.to });
  assert.equal(sent.statusCode, 200);
  assert.equal(JSON.stringify(sent.body).includes(f.code()), false);
  const verified = await f.request('/auth/verify-otp', { email: message.to, otp: f.code() });
  assert.equal(verified.statusCode, 200);
  const token = verified.body.data.resetToken;
  assert.ok(token);
  const changed = await f.request('/auth/reset-password', { newPassword: 'only-test-password' }, token);
  assert.equal(changed.statusCode, 200);
  const replay = await f.request('/auth/reset-password', { newPassword: 'another-test-password' }, token);
  assert.equal(replay.statusCode, 400);
  assert.equal(f.changes(), 1);
});
test('Recovery route rejects forged token without changing any password', async () => {
  const f = recoveryFixture();
  assert.equal((await f.request('/auth/reset-password', { newPassword: 'only-test-password' }, 'forged')).statusCode, 400);
  assert.equal(f.changes(), 0);
});
test('Auth outage does not make a consumed reset token replayable', async () => {
  const f = recoveryFixture();
  await f.request('/auth/forgot-password', { email: message.to });
  const verified = await f.request('/auth/verify-otp', { email: message.to, otp: f.code() });
  const token = verified.body.data.resetToken;
  let updates = 0;
  f.auth.adminUpdateUser = async () => { updates++; throw Error('simulated failure'); };
  await assert.rejects(() => f.request('/auth/reset-password', { newPassword: 'only-test-password' }, token));
  assert.equal((await f.request('/auth/reset-password', { newPassword: 'only-test-password' }, token)).statusCode, 400);
  assert.equal(updates, 1);
});

test('Real local HTTP timeout is bounded and never falls through to Resend', async () => {
  const http = require('node:http');
  const server = http.createServer(() => {}); // Accept request, never respond.
  await new Promise(resolve => server.listen(0, '127.0.0.1', resolve));
  const endpoint = `http://127.0.0.1:${server.address().port}/send`;
  const calls = [];
  try {
    const svc = load('services/email.service.js', {
      process: { env: { NODE_ENV: 'production', MAIL_PROVIDER: 'auto', SMTP2GO_API_KEY: 'fake', SMTP2GO_FROM: 'sender@example.test', SMTP2GO_API_URL: endpoint, SMTP2GO_TIMEOUT: '100', RESEND_API_KEY: 'fake', EMAIL_FROM: 'sender@example.test', RESEND_SENDER_VERIFIED: 'true' } },
      fetch: (url, options) => { calls.push(url); if (url !== endpoint) throw Error('External network blocked'); return fetch(url, options); },
    });
    const start = Date.now();
    const result = await svc.sendCodeEmail(message);
    assert.equal(result.sent, false);
    assert.equal(result.reason, 'timeout');
    assert.ok(Date.now() - start < 2000);
    assert.equal(calls.length, 1);
  } finally {
    server.closeAllConnections();
    await new Promise(resolve => server.close(resolve));
  }
});

test('Expired and modified reset capabilities cannot authorize password changes', async () => {
  const db = store(); let code;
  const svc = otp(db, async msg => { code = msg.code; return { sent: true }; });
  await svc.issueCode({ email: message.to, purpose: 'password_reset' });
  const result = await svc.verifyCode({ email: message.to, code, purpose: 'password_reset', createResetToken: true });
  const altered = (result.resetToken[0] === 'A' ? 'B' : 'A') + result.resetToken.slice(1);
  assert.equal(await svc.consumeResetToken(altered), null);
  db.rows[0].expiresAt = new Date(0);
  assert.equal(await svc.consumeResetToken(result.resetToken), null);
});
test('Send and verification budgets are separate', () => {
  const svc = load('middlewares/codeSendLimiter.js');
  const send = svc.codeSendLimiter({ perIp: 1, perEmail: 1 }); const verify = svc.codeVerifyLimiter({ perIp: 1, perEmail: 1 });
  assert.equal(invoke(send, 'ip1', message.to), 200);
  assert.equal(invoke(send, 'ip1', message.to), 429);
  assert.equal(invoke(verify, 'ip1', message.to), 200);
});
for (const factory of ['codeSendLimiter', 'codeVerifyLimiter']) {
  test(`${factory} limits email across IPs and IP across emails`, () => {
    const svc = load('middlewares/codeSendLimiter.js'); const middleware = svc[factory]({ perIp: 2, perEmail: 1 });
    assert.equal(invoke(middleware, 'ip1', 'a@example.test'), 200);
    assert.equal(invoke(middleware, 'ip2', ' A@example.test '), 429);
    assert.equal(invoke(middleware, 'ip1', 'b@example.test'), 200);
    assert.equal(invoke(middleware, 'ip1', 'c@example.test'), 429);
  });
}
