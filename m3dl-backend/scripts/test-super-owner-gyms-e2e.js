/**
 * Sprint 18.7 — Super Owner Gyms endpoints verification.
 * Boots the real backend, seeds the standard fixtures, then asserts the
 * /super-owner/gyms/list, /dashboard, /filters, suspend/reactivate, and
 * bulk suspend/reactivate routes (bulk routes were shadowed by :id routes —
 * the ordering fix is verified here by exercising both).
 */
process.env.PORT = process.env.TEST_PORT || '5299';
process.env.NODE_ENV = 'test';
require('dotenv').config({ override: false });

const { seedFixtures, prewarmSessions } = require('./seed-freeze-announce-test');
const cacheService = require('../src/services/cache.service');
const prisma = require('../src/config/prisma');

const BASE = `http://localhost:${process.env.PORT}/api`;
let passed = 0, failed = 0;

function record(name, ok, detail = '') {
  if (ok) passed += 1; else failed += 1;
  console.log(`${ok ? 'PASS' : 'FAIL'}  ${name}${detail ? ' — ' + detail : ''}`);
}

async function api(token, method, path, body) {
  const res = await fetch(BASE + path, {
    method,
    headers: {
      'Content-Type': 'application/json',
      Accept: 'application/json',
      ...(token ? { Authorization: `Bearer ${token}` } : {}),
    },
    body: body ? JSON.stringify(body) : undefined,
  });
  const json = await res.json().catch(() => ({}));
  const data = json && json.success === true && 'data' in json ? json.data : json;
  return { status: res.status, body: data, raw: json };
}

async function main() {
  console.log('=== GYMS endpoints verification: seed + boot ===');
  const fixtures = await seedFixtures();
  const tokens = await prewarmSessions(cacheService, fixtures.users);

  // Boot the real server on TEST_PORT
  console.log(`=== Booting backend on :${process.env.PORT} ===`);
  require('../src/server.js');
  const http = require('http');
  for (let i = 0; i < 30; i++) {
    const ok = await new Promise((resolve) => {
      http.get({ host: 'localhost', port: Number(process.env.PORT), path: '/', timeout: 2000 }, (resp) => {
        resp.resume(); resolve(true);
      }).on('error', () => resolve(false));
    });
    if (ok) break;
    await new Promise((r) => setTimeout(r, 500));
  }

  const superToken = tokens.superOwner;
  const ownerToken = tokens.ownerA;
  const { gymA, gymB } = fixtures.gyms;

  // 1. Dashboard KPIs
  const kpis = await api(superToken, 'GET', '/super-owner/gyms/dashboard');
  record('G1 dashboard KPIs', kpis.status === 200 && kpis.body.kpis && kpis.body.kpis.totalGyms !== undefined);

  // 2. Gym list returns both test gyms
  const list = await api(superToken, 'GET', '/super-owner/gyms/list?limit=50');
  const names = (list.body || []).map((g) => g.name).join(',');
  record('G2 gym list 200 + contains Gym A', list.status === 200 && names.includes('Gym A') && names.includes('Gym B'), names);

  // 3. Filters endpoint
  const filters = await api(superToken, 'GET', '/super-owner/gyms/filters');
  record('G3 filters endpoint 200', filters.status === 200, `cities=${(filters.body.cities || []).length}`);

  // 4. Non-super forbidden
  const forbidden = await api(ownerToken, 'GET', '/super-owner/gyms/list');
  record('G4 owner forbidden from super gyms list', forbidden.status === 403);

  // 5. Gym profile overview
  const prof = await api(superToken, 'GET', `/super-owner/gyms/profile/${gymA.id}`);
  record('G5 gym profile overview 200', prof.status === 200 && prof.body.id === gymA.id, `revenue=${prof.body.revenue}`);

  // 6. Suspend Gym B
  const susp = await api(superToken, 'POST', `/super-owner/gyms/${gymB.id}/suspend`);
  record('G6 suspend Gym B', susp.status === 200, JSON.stringify(susp.body).slice(0, 80));

  // 7. Gym B now inactive in list
  const list2 = await api(superToken, 'GET', '/super-owner/gyms/list?limit=50');
  const bRow = (list2.body || []).find((g) => g.id === gymB.id);
  record('G7 Gym B marked inactive', bRow && bRow.isActive === false);

  // 8. BULK reactivate (previously shadowed by :id route) — restore both
  const bulk = await api(superToken, 'POST', '/super-owner/gyms/bulk/reactivate', { ids: [gymB.id] });
  record('G8 bulk reactivate reaches bulk handler', bulk.status === 200 && !String(bulk.raw.message || '').includes('not found'), JSON.stringify(bulk.raw).slice(0, 100));

  // 9. Gym B active again after bulk
  const list3 = await api(superToken, 'GET', '/super-owner/gyms/list?limit=50');
  const bRow2 = (list3.body || []).find((g) => g.id === gymB.id);
  record('G9 Gym B reactivated via bulk', bRow2 && bRow2.isActive === true);

  // 10. Website visibility toggle
  const vis = await api(superToken, 'POST', `/super-owner/gyms/${gymA.id}/website-visibility`);
  record('G10 website visibility toggle 200', vis.status === 200, JSON.stringify(vis.body).slice(0, 80));

  // Cleanup: ensure both gyms active
  await prisma.gym.updateMany({ where: { id: { in: [gymA.id, gymB.id] } }, data: { isActive: true } });
  await prisma.$disconnect();

  console.log('\n=== GYMS ENDPOINTS SUMMARY ===');
  console.log(`Total: ${passed + failed} | PASSED: ${passed} | FAILED: ${failed}`);
  process.exit(failed > 0 ? 1 : 0);
}

main().catch((e) => { console.error('FATAL', e); process.exit(1); });