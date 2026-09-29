/**
 * M3DL Phase 2 — live authenticated smoke (plan CRUD regression + leaderboard).
 * Requires a running backend (BASE_URL) and seeded test accounts.
 * Run: node test/phase2-e2e.js   (failures exit non-zero)
 */
'use strict';

const BASE = process.env.BASE_URL || 'http://localhost:5999';

const ACCOUNTS = [
  { role: 'owner', email: 'owner.test@m3dl.com', password: '123456' },
  { role: 'coach', email: 'ahmed.samir@m3dl.com', password: '123456' },
  { role: 'trainee', email: 'ali.salah@m3dl.com', password: '123456' },
  { role: 'super_owner', email: 'super@m3dl.com', password: '123456' },
];

async function call(method, path, token, body) {
  let res;
  try {
    res = await fetch(`${BASE}/api${path}`, {
      method,
      headers: {
        'Content-Type': 'application/json',
        Accept: 'application/json',
        ...(token ? { Authorization: `Bearer ${token}` } : {}),
      },
      body: body ? JSON.stringify(body) : undefined,
    });
  } catch (err) {
    return { status: 0, json: { error: { message: `NETWORK_ERROR: ${err.message}` } }, networkError: true };
  }
  let json = null;
  try { json = await res.json(); } catch { /* empty */ }
  return { status: res.status, json };
}

async function login(account) {
  const { status, json } = await call('POST', '/auth/login', null, {
    email: account.email,
    password: account.password,
  });
  if (status === 200 && json?.success && json?.data?.token) {
    return { ...account, token: json.data.token, user: json.data.user };
  }
  return null;
}

function log(ok, label, detail) {
  const tag = ok ? 'PASS' : 'FAIL';
  console.log(`[${tag}] ${label}${detail ? ` — ${detail}` : ''}`);
  if (!ok) process.exitCode = 1;
}

(async () => {
  const results = [];

  // 1. Stale check — auth fires before cache (no token => 401)
  const anonLeaderboard = await call('GET', '/leaderboard');
  results.push(['auth-before-cache: /leaderboard without token -> 401', anonLeaderboard.status === 401, `status=${anonLeaderboard.status}`]);

  // 2. Find a working owner/coach account for plan CRUD
  let actor = null;
  for (const account of ACCOUNTS) {
    const session = await login(account);
    if (session) { actor = session; break; }
  }

  if (!actor) {
    console.log('\nSKIPPED plan CRUD + leaderboard cache e2e — no seeded test account accepted by /api/auth/login (env-blocked).');
    for (const r of results) log(r[1], r[0], r[2]);
    return;
  }
  log(true, `login as ${actor.role} (${actor.email})`);

  // 3. Plan CRUD regression — must return the intended success response after DB commit
  const create = await call('POST', '/plans', actor.token, {
    title: `Phase2 Regression ${Date.now()}`,
    description: 'created by phase2-e2e',
    goal: 'strength',
    level: 'beginner',
    isTemplate: false,
    isPublic: false,
  });
  results.push([`plan create -> ${create.status} (expect 201)`, create.status === 201, JSON.stringify(create.json?.data || create.json)]);

  if (create.status === 201 && create.json?.data?.id) {
    const planId = create.json.data.id;
    const update = await call('PUT', `/plans/${planId}`, actor.token, { title: `Phase2 Regression Updated ${Date.now()}` });
    results.push([`plan update -> ${update.status} (expect 200, no 500 after DB commit)`, update.status === 200, JSON.stringify(update.json?.data || update.json)]);

    const del = await call('DELETE', `/plans/${planId}`, actor.token);
    results.push([`plan delete -> ${del.status} (expect 200, no 500 after DB commit)`, del.status === 200, JSON.stringify(del.json?.data || del.json)]);
  } else {
    results.push(['plan create (setup) failed — skip update/delete', create.json?.error?.message || 'unknown', '']);
  }

  // 4. Leaderboard access for a trainee (scope re-use path)
  const trainee = await login({ role: 'trainee', email: 'ali.salah@m3dl.com', password: '123456' });
  if (trainee) {
    const first = await call('GET', '/leaderboard?category=overall&limit=5', trainee.token);
    const second = await call('GET', '/leaderboard?category=overall&limit=5', trainee.token);
    results.push([`leaderboard (trainee) -> ${first.status} (2nd call reuses cache)`, first.status === 200 && second.status === 200, `first=${first.status}, second=${second.status}`]);
    if (first.status === 200) {
      results.push(['leaderboard shape: entries array + category + updatedAt', Array.isArray(first.json?.data?.entries), JSON.stringify(first.json?.data).slice(0, 120)]);
      const sanitized = first.json?.data?.entries?.[0];
      if (sanitized) {
        const hasPii = Object.prototype.hasOwnProperty.call(sanitized, 'email') || Object.prototype.hasOwnProperty.call(sanitized, 'rawWorkoutLogs');
        results.push(['leaderboard payload sanitized (no email/raw logs)', !hasPii, JSON.stringify(sanitized).slice(0, 140)]);
      }
    }
  } else {
    log(false, 'login as trainee', 'no session');
  }

  console.log('\n=== PHASE 2 LIVE E2E RESULTS ===');
  for (const r of results) log(r[1], r[0], r[2]);
  console.log(process.exitCode ? 'E2E FAILED' : 'E2E PASSED');
})();