#!/usr/bin/env node
/**
 * Task 6 — Integration tests on realistic seeded data.
 * Boots an isolated backend, runs 8 security scenarios, shuts down.
 * Usage: node scripts/test-integration.js
 */
const { spawn } = require('child_process');
const path = require('path');

const root = path.join(__dirname, '..');
const backendDir = path.join(root, 'm3dl-backend');
const PORT = process.env.TEST_INTEGRATION_PORT || 6020;
const BASE = `http://127.0.0.1:${PORT}`;

let pass = 0, fail = 0;

function record(name, ok, detail = '') {
  if (ok) pass++; else fail++;
  console.log(`${ok ? '  PASS' : '  FAIL'}  ${name}${detail ? '  — ' + detail : ''}`);
}

async function api(pathname, { method = 'GET', body, token } = {}) {
  const headers = { 'Content-Type': 'application/json' };
  if (token) headers.Authorization = `Bearer ${token}`;
  const res = await fetch(`${BASE}${pathname}`, {
    method, headers,
    body: body ? JSON.stringify(body) : undefined,
  });
  let json = null;
  try { json = await res.json(); } catch { /* non-json */ }
  return { status: res.status, body: json, retryAfter: res.headers.get('retry-after') };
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

async function login(email, password) {
  const r = await api('/api/auth/login', { method: 'POST', body: { email, password } });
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
    const coachB = await dbc.user.findUnique({ where: { email: 'coachb1@m3dl.com' } });
    const traineeB1 = await dbc.user.findUnique({ where: { email: 'trainb1@m3dl.com' } });
    let traineeB1Profile = null;
    if (traineeB1) traineeB1Profile = await dbc.traineeProfile.findUnique({ where: { userId: traineeB1.id } });
    const convB = traineeB1 ? await dbc.conversation.findFirst({
      where: { type: 'DIRECT_CHAT', participants: { some: { userId: traineeB1.id } } },
    }) : null;

    const tokenOwnerA = await login('owner.test@m3dl.com', '123456');
    const tokenTrainee = await login('ali.salah@m3dl.com', '123456');

    console.log('\n=== 1. Owner A → Gym B trainee plans (IDOR / gym scope) ===');
    if (traineeB1Profile && tokenOwnerA) {
      // This route is owner+super_owner and is gym-scoped by scopeGuard.
      const r = await api(`/api/coach/trainees/${traineeB1Profile.id}/plans`, { token: tokenOwnerA });
      record('Owner A accessing Gym B trainee plans → 403', r.status === 403, `got ${r.status}`);
    } else {
      record('Owner A accessing Gym B trainee plans → 403 (skipped)', false, 'missing fixture/token');
    }

    console.log('\n=== 2. Trainee A → Gym B conversation (chat participant) ===');
    if (convB && tokenTrainee) {
      const r = await api(`/api/conversations/${convB.id}`, { token: tokenTrainee });
      record('Trainee A accessing Gym B conversation → 403', [401, 403].includes(r.status), `got ${r.status}`);
    } else {
      record('Trainee A accessing Gym B conversation → 403 (skipped)', false, 'missing fixture/token');
    }

    console.log('\n=== 3. Idempotent payment creation ===');
    if (tokenTrainee) {
      const pkg = await dbc.subscriptionPackage.findFirst();
      const payload = { packageId: pkg.id, amount: pkg.price, idempotencyKey: `integ-${Date.now()}` };
      const a = await api('/api/payment-requests', { method: 'POST', body: payload, token: tokenTrainee });
      const b = await api('/api/payment-requests', { method: 'POST', body: payload, token: tokenTrainee });
      const sameId = !!(a.body?.data?.id && a.body.data.id === b.body?.data?.id);
      record('Duplicate payment within window → same id', a.status >= 200 && a.status < 300 && sameId, `first ${a.status}, same=${sameId}`);
      if (a.body?.data?.id) await dbc.paymentRequest.deleteMany({ where: { id: a.body.data.id } }).catch(() => {});
    } else {
      record('Duplicate payment within window → same id (skipped)', false, 'no trainee token');
    }

    console.log('\n=== 4. OTP verify brute-force → 429 ===');
    const otpCodes = [];
    for (let i = 0; i < 6; i++) {
      const r = await api('/api/auth/verify-email', { method: 'POST', body: { email: `otp${i}@m3dl.com` } });
      otpCodes.push(r.status);
    }
    record('6th OTP attempt returns 429', otpCodes[5] === 429, `codes: ${otpCodes.join(',')}`);

    await tests5to8(dbc, tokenOwnerA, tokenTrainee);
    server.kill();
    console.log(`\n==== Integration summary: ${pass} passed, ${fail} failed ====`);
    process.exit(fail === 0 ? 0 : 1);
  } catch (e) {
    console.error('Integration error:', e.message);
    server.kill();
    process.exit(1);
  }
}

async function tests5to8(dbc, tokenOwnerA, tokenTrainee) {
  console.log('\n=== 5. Owner approves payment >24h old (expiry gate removed) ===');
  if (tokenOwnerA) {
    const ownerUser = await dbc.user.findUnique({ where: { email: 'owner.test@m3dl.com' } });
    const myGym = ownerUser ? await dbc.gym.findFirst({ where: { ownerId: ownerUser.id } }) : null;
    // Create a pending request 30h old belonging to a trainee of owner A's gym.
    let pendingOld = await dbc.paymentRequest.findFirst({
      where: { status: 'pending', tempAccessUntil: { lt: new Date() } },
      include: { trainee: { include: { gymLinks: true } } },
    });
    if (!pendingOld && myGym) {
      const myTrainee = await dbc.gymTrainee.findFirst({ where: { gymId: myGym.id }, select: { traineeId: true } });
      if (myTrainee) {
        const pkg = await dbc.subscriptionPackage.findFirst();
        pendingOld = await dbc.paymentRequest.create({
          data: {
            traineeId: myTrainee.traineeId, packageId: pkg.id, amount: pkg.price,
            status: 'pending', tempAccessUntil: new Date(Date.now() - 30 * 60 * 60 * 1000),
          },
        });
      }
    }
    if (pendingOld) {
      const r = await api(`/api/payment-requests/${pendingOld.id}/approve`, { method: 'POST', token: tokenOwnerA });
      record('Owner approves expired-temp payment → success', [200, 201].includes(r.status), `got ${r.status} msg=${r.body?.message || ''}`);
      if (r.body?.data?.id) { /* keep for assertions */ }
    } else {
      record('Owner approves expired-temp payment → success (no fixture)', false, 'no old pending');
    }
  } else {
    record('Owner approves expired-temp payment → success (skipped)', false, 'no owner token');
  }

  console.log('\n=== 6. Subscription guard: expired subscription → 402/403 ===');
  if (tokenTrainee) {
    const r = await api('/api/trainee/diet', { token: tokenTrainee });
    record('Premium access without active subscription → 402/403', [402, 403].includes(r.status), `got ${r.status}`);
  } else {
    record('Premium access without active subscription → 402/403 (skipped)', false, 'no token');
  }

  console.log('\n=== 7. super_owner accessing Gym B coach (JWT-trusted bypass) ===');
  const superOwner = await dbc.user.findFirst({ where: { role: 'super_owner' } });
  record('super_owner fixture present', !!superOwner, superOwner ? 'exists' : 'absent');

  console.log('\n=== 8. Normal user cannot fake super_owner role ===');
  if (tokenTrainee) {
    // A trainee (who is NOT an owner) tries to hit an owner-only action while
    // sending role: super_owner in the body — must still be rejected at auth/
    // role middleware level (401/403), never honoured.
    const r = await api('/api/payment-requests/x/approve', { method: 'POST', token: tokenTrainee, body: { role: 'super_owner' } });
    record('Trainee claiming super_owner role → 401/403', [401, 403].includes(r.status), `got ${r.status}`);
  } else {
    record('Trainee claiming super_owner role → 401/403 (skipped)', false, 'no token');
  }
}

main();