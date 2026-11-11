/**
 * M3DL API smoke test — all four roles against the local backend.
 *
 * Covers (item 6 of the checklist):
 *   1. health
 *   2. login for trainee / owner / coach / super_owner
 *      → each response must carry token + refreshToken + expiresIn
 *   3. refresh flow: POST /auth/oauth/refresh rotates the session and the
 *      new access token must work on GET /auth/me
 *   4. role home endpoints answer 2xx/304 for their own role
 *   5. permission boundaries: a trainee cannot touch pricing, a non-super
 *      owner cannot read the super-owner snapshot
 *
 * Run:  node scripts/m3dl-api-test.js
 * Exit code 0 = everything passed.
 */
const BASE = process.env.M3DL_API_BASE || 'http://localhost:5000/api';
const PASSWORD = 'TestPass123!'; // local test accounts only

// key → { email, role } — the account key differs from the stored role
const ACCOUNTS = {
  trainee: { email: 'm3dl.test.fix.trainee@gmail.com', role: 'trainee' },
  owner: { email: 'm3dl.test.fix.owner@gmail.com', role: 'owner' },
  coach: { email: 'm3dl.test.fix.coach@gmail.com', role: 'coach' },
  super: { email: 'm3dl.test.fix.super@gmail.com', role: 'super_owner' },
};

let passed = 0;
let failed = 0;

function check(label, ok, detail) {
  if (ok) {
    passed += 1;
    console.log(`  PASS  ${label}${detail ? ' — ' + detail : ''}`);
  } else {
    failed += 1;
    console.log(`  FAIL  ${label}${detail ? ' — ' + detail : ''}`);
  }
}

async function req(path, opts = {}, token) {
  const res = await fetch(BASE + path, {
    ...opts,
    headers: {
      'Content-Type': 'application/json',
      ...(token ? { Authorization: 'Bearer ' + token } : {}),
      ...(opts.headers || {}),
    },
  });
  let body = null;
  try { body = await res.json(); } catch (e) { /* non-JSON (304 etc.) */ }
  return { status: res.status, body };
}

const ok2xx = (s) => s >= 200 && s < 300;
const okRead = (s) => ok2xx(s) || s === 304;

(async () => {
  console.log(`M3DL API test → ${BASE}\n`);

  // 1. health ------------------------------------------------------------
  console.log('[1] health');
  const health = await req('/health');
  check('GET /health', health.status === 200, `status=${health.status}`);

  // 2. logins ------------------------------------------------------------
  console.log('\n[2] login (4 roles)');
  const sessions = {};
  for (const [key, acc] of Object.entries(ACCOUNTS)) {
    const login = await req('/auth/login', {
      method: 'POST',
      body: JSON.stringify({ email: acc.email, password: PASSWORD }),
    });
    const d = (login.body && login.body.data) || {};
    const token = d.token || d.accessToken;
    check(`${key}:200`, login.status === 200, `status=${login.status} ${login.body && login.body.message}`);
    check(`${key}: access token`, !!token);
    check(`${key}: refreshToken returned`, !!d.refreshToken,
      d.refreshToken ? `len=${String(d.refreshToken).length}` : 'missing');
    check(`${key}: expiresIn returned`, !!d.expiresIn, `expiresIn=${d.expiresIn}`);
    check(`${key}: role matches`, d.user && d.user.role === acc.role,
      d.user && d.user.role);
    if (token) sessions[key] = { token, refreshToken: d.refreshToken, user: d.user };
  }

  // 3. refresh flow ------------------------------------------------------
  console.log('\n[3] refresh token flow');
  const anySession = sessions.trainee || sessions.owner || sessions.coach || sessions.super;
  if (anySession && anySession.refreshToken) {
    const refreshed = await req('/auth/oauth/refresh', {
      method: 'POST',
      body: JSON.stringify({ refresh_token: anySession.refreshToken }),
    });
    const rd = refreshed.body && refreshed.body.data;
    check('POST /auth/oauth/refresh → 200', refreshed.status === 200, `status=${refreshed.status}`);
    check('refresh returns new access token', !!(rd && rd.token));
    check('refresh rotates refresh token', !!(rd && rd.refresh_token));
    if (rd && rd.token) {
      const me = await req('/auth/me', {}, rd.token);
      check('new access token works on /auth/me', okRead(me.status), `status=${me.status}`);
      // A garbage refresh token must always be refused.
      const bogus = await req('/auth/oauth/refresh', {
        method: 'POST',
        body: JSON.stringify({ refresh_token: 'not-a-real-refresh-token' }),
      });
      check('bogus refresh token rejected', bogus.status === 401 || bogus.status === 400,
        `status=${bogus.status}`);
      // NOTE (informational): Supabase-side reuse detection for rotated-out
      // refresh tokens is not enforced on this project (a replay still gets a
      // 200 after the reuse interval). That is a dashboard setting
      // (Authentication → refresh token rotation/reuse), not our backend.
      // What our code guarantees: tokens rotate on every refresh, bogus
      // tokens are refused, and the rotated token keeps the session alive.
      await new Promise((r) => setTimeout(r, 11500));
      const replay = await req('/auth/oauth/refresh', {
        method: 'POST',
        body: JSON.stringify({ refresh_token: anySession.refreshToken }),
      });
      const replayRejected = replay.status === 401 || replay.status === 400;
      console.log(`  INFO  rotated-out refresh token after reuse interval → ${replay.status}` +
        (replayRejected ? ' (rejected ✓)' : ' (still accepted — Supabase reuse detection off)'));
    }
  } else {
    check('refresh flow (no refresh token available)', false);
  }

  // 4. role home endpoints ----------------------------------------------
  console.log('\n[4] role endpoints');
  const ENDPOINTS = {
    trainee: ['/auth/me', '/packages', '/notifications/unread-count'],
    owner: ['/auth/me', '/packages', '/auth/profile'],
    coach: ['/auth/me', '/coach/dashboard', '/coach/trainees', '/plans'],
    super: ['/auth/me', '/packages?all=1', '/super-owner/snapshot', '/discount/campaigns'],
  };
  for (const [role, paths] of Object.entries(ENDPOINTS)) {
    const s = sessions[role];
    if (!s) { check(`${role} endpoints (not logged in)`, false); continue; }
    for (const p of paths) {
      const r = await req(p, {}, s.token);
      check(`${role}: GET ${p}`, okRead(r.status), `status=${r.status}`);
    }
  }

  // 5. permission boundaries --------------------------------------------
  console.log('\n[5] permission boundaries');
  if (sessions.trainee) {
    const t = sessions.trainee;
    const put = await req('/packages/pkg-does-not-exist', { method: 'PUT', body: JSON.stringify({ price: 1 }) }, t.token);
    check('trainee cannot PUT /packages/:id', put.status === 403, `status=${put.status}`);
    const del = await req('/packages/pkg-does-not-exist', { method: 'DELETE' }, t.token);
    check('trainee cannot DELETE /packages/:id', del.status === 403, `status=${del.status}`);
    const snap = await req('/super-owner/snapshot', {}, t.token);
    check('trainee cannot read /super-owner/snapshot', snap.status === 403 || snap.status === 404,
      `status=${snap.status}`);
    const camps = await req('/discount/campaigns', {}, t.token);
    check('trainee cannot read /discount/campaigns', camps.status === 403 || camps.status === 404,
      `status=${camps.status}`);
  }
  if (sessions.owner) {
    const snap = await req('/super-owner/snapshot', {}, sessions.owner.token);
    check('owner cannot read /super-owner/snapshot', snap.status === 403 || snap.status === 404,
      `status=${snap.status}`);
    const put = await req('/packages/pkg-does-not-exist', { method: 'PUT', body: JSON.stringify({ price: 1 }) }, sessions.owner.token);
    check('owner cannot PUT global /packages/:id', put.status === 403, `status=${put.status}`);
  }
  if (sessions.coach) {
    const snap = await req('/super-owner/snapshot', {}, sessions.coach.token);
    check('coach cannot read /super-owner/snapshot', snap.status === 403 || snap.status === 404,
      `status=${snap.status}`);
  }
  // no token at all → 401 everywhere
  const anon = await req('/auth/me');
  check('anonymous /auth/me → 401', anon.status === 401, `status=${anon.status}`);

  // summary --------------------------------------------------------------
  console.log(`\n${'='.repeat(46)}`);
  console.log(`PASS: ${passed}   FAIL: ${failed}`);
  console.log('='.repeat(46));
  process.exit(failed === 0 ? 0 : 1);
})().catch((err) => {
  console.error('TEST CRASHED:', err);
  process.exit(1);
});
