const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const crypto = require('node:crypto');

function fixture(file, linked = false) {
  const calls = [];
  const application = { id: 'application', status: 'pending', ownerName: 'Test Owner', gymName: 'Test Gym', email: 'test@example.test', numberOfBranches: 1, createdUserId: linked ? 'existing-user' : null };
  const prisma = {
    ownerApplication: { findUnique: async () => application, update: async () => ({}) },
    user: {
      findUnique: async () => linked ? { id: 'existing-user', role: 'owner', email: application.email, supabaseId: 'existing-auth' } : null,
      create: async ({ data }) => { calls.push({ operation: 'dbCreate', data }); return { id: 'new-user', ...data, coachProfile: { id: 'profile' } }; },
      update: async ({ data }) => { calls.push({ operation: 'dbUpdate', data }); return { id: 'existing-user', ...data }; },
    },
    gym: { findFirst: async () => ({ id: 'gym', name: 'Test Gym' }), create: async ({ data }) => ({ id: 'gym', ...data }) },
    traineeProfile: { create: async ({ data }) => ({ id: 'profile', ...data }) },
    traineeSettings: { create: async () => ({}) },
    gymTrainee: { create: async () => ({}) }, gymCoach: { create: async () => ({}) },
    chatMessage: { create: async () => ({}) }, systemMessage: { create: async () => ({}) },
  };
  prisma.$transaction = work => work(prisma);
  const auth = {
    adminCreateUser: async (email, password, metadata, confirmed) => { calls.push({ operation: 'authCreate', password, confirmed }); return { id: 'new-auth' }; },
    adminDeleteUser: async () => { calls.push({ operation: 'authDelete' }); },
  };
  class AppError extends Error { constructor(message, status, code) { super(message); this.code = code; } }
  const cache = new Proxy({}, { get: () => async () => {} });
  const imports = { '../config/prisma': prisma, '../auth/auth.service': auth,
    '../services/cache.service': cache, '../middlewares/asyncHandler': fn => fn,
    '../utils/AppError': AppError, '../utils/response': { success: (res, data) => { res.body = { success: true, data }; } },
    '../utils/pagination': {}, crypto,
    '../utils/systemInbox': { notifySuperOwners: async () => {}, notifyUsers: async () => {} },
  };
  const module = { exports: {} };
  vm.runInNewContext(fs.readFileSync(path.join(__dirname, '../src/controllers', file), 'utf8'), {
    module, exports: module.exports, console: { error() {} },
    require(name) { if (!(name in imports)) throw Error(`Blocked import: ${name}`); return imports[name]; },
  });
  const req = { body: { username: 'test-owner', password: 'fixture-admin-chosen-password', name: 'Test Member', email: 'test@example.test' }, params: { id: 'application' }, user: { id: 'admin' } };
  const res = { statusCode: 200, status(n) { this.statusCode = n; return this; }, json(data) { this.body = data; return this; } };
  const invoke = name => module.exports[name](req, res, err => { throw err; });
  return { calls, req, res, invoke };
}

test('Owner approval must not return password in API response', async () => {
  const f = fixture('owner-application.controller.js'); await f.invoke('approveApplication');
  assert.equal(Object.hasOwn(f.res.body.data, 'password'), false);
});
test('Owner approval must not choose the customers password', async () => {
  const f = fixture('owner-application.controller.js'); await f.invoke('approveApplication');
  assert.equal(f.calls.some(c => c.operation === 'authCreate' && c.password === f.req.body.password), false);
});
test('Owner approval must not bypass mailbox verification', async () => {
  const f = fixture('owner-application.controller.js'); await f.invoke('approveApplication');
  assert.equal(f.calls.some(c => c.operation === 'authCreate' && c.confirmed), false);
});
test('Approval of a linked existing account must preserve its Auth identity', async () => {
  const f = fixture('owner-application.controller.js', true); await f.invoke('approveApplication');
  assert.equal(f.calls.some(c => c.operation === 'authCreate' || c.operation === 'authDelete'), false);
});
test('Owner-created trainee must choose own password', async () => {
  const f = fixture('owner-actions.controller.js'); await f.invoke('createTrainee');
  assert.equal(f.calls.some(c => c.operation === 'authCreate' && c.password === f.req.body.password), false);
});
test('Owner-created trainee must verify own mailbox', async () => {
  const f = fixture('owner-actions.controller.js'); await f.invoke('createTrainee');
  assert.equal(f.calls.some(c => c.operation === 'authCreate' && c.confirmed), false);
});
test('Owner-created coach ignores supplied password and stays unconfirmed', async () => {
  const f = fixture('owner-actions.controller.js'); await f.invoke('createCoach');
  const creation = f.calls.find(c => c.operation === 'authCreate');
  assert.ok(creation);
  assert.equal(creation.password === f.req.body.password, false);
  assert.equal(creation.confirmed, false);
  assert.equal(JSON.stringify(f.res.body).includes(creation.password), false);
});
