/**
 * Sprint 18 E2E — Freeze + Announcements end-to-end test driver.
 *
 * Boots the REAL backend (same process so the in-memory JWT session cache is
 * shared), seeds isolated fixtures, then drives the REAL HTTP API and asserts
 * the actual user journeys + final database state at every step.
 *
 * The JWT cache pre-warming replaces only the EXTERNAL Supabase network call:
 * every other layer (middleware → controller → service → Prisma → Postgres →
 * cache invalidation) runs untouched, exactly as in production.
 *
 * Run:  node scripts/test-freeze-announce-e2e.js
 */
process.env.PORT = process.env.TEST_PORT || '5199';
process.env.NODE_ENV = 'test'; // disables auth login limiter (not used here)
require('dotenv').config({ override: false });

const http = require('http');
const { seedFixtures, prewarmSessions } = require('./seed-freeze-announce-test');
const cacheService = require('../src/services/cache.service');
const prisma = require('../src/config/prisma');

const BASE = `http://localhost:${process.env.PORT}/api`;

let results = [];
let passed = 0;
let failed = 0;

function record(id, name, ok, detail = '') {
  results.push({ id, name, ok, detail });
  if (ok) passed += 1; else failed += 1;
  console.log(`${ok ? 'PASS' : 'FAIL'}  #${id} ${name}${detail ? ' — ' + detail : ''}`);
}

async function api(token, method, path, body) {
  const url = BASE + path;
  const res = await fetch(url, {
    method,
    headers: {
      'Content-Type': 'application/json',
      Accept: 'application/json',
      ...(token ? { Authorization: `Bearer ${token}` } : {}),
    },
    body: body ? JSON.stringify(body) : undefined,
  });
  const json = await res.json().catch(() => ({}));
  // The backend wraps payloads as { success, message, data }; unwrap `.data`
  // so assertions can read the payload directly (errors keep the raw body).
  const data = json && json.success === true && 'data' in json ? json.data : json;
  return { status: res.status, body: data, raw: json };
}

function expectStatus(r, code) {
  return { ok: r.status === code, detail: `HTTP ${r.status} (want ${code}) ${JSON.stringify(r.body.message || r.body.code || '').slice(0, 120)}` };
}

const DAY = 86400000;

/** Delete Freeze/Announcement/Notification rows created by previous test runs. */
async function pruneTestData(fixtures) {
  const testUserIds = Object.values(fixtures.users).map((u) => u.id);
  const testTraineeIds = ['traineeProfileA', 'traineeProfileB', 'traineeProfileC', 'independentProfile']
    .map((k) => fixtures.profiles[k])
    .filter(Boolean)
    .map((p) => p.id);
  await prisma.announcementRead.deleteMany({ where: { userId: { in: testUserIds } } });
  await prisma.announcement.deleteMany({
    where: { OR: [{ createdById: { in: testUserIds } }, { gymId: { in: [fixtures.gyms.gymA.id, fixtures.gyms.gymB.id] } }] },
  });
  await prisma.subscriptionFreeze.deleteMany({ where: { traineeId: { in: testTraineeIds } } });
  await prisma.paymentRequest.deleteMany({ where: { traineeId: { in: testTraineeIds }, note: { contains: 'تجميد' } } });
  await prisma.notification.deleteMany({ where: { userId: { in: testUserIds } } });
  await seedFixtures(); // re-add Trainee C exhausted allowance freezes
}

async function main() {
  console.log('=== Sprint 18 E2E setup: seed fixtures + pre-warm sessions ===');
  const fixtures = await seedFixtures();
  const tokenByUser = await prewarmSessions(cacheService, fixtures.users);
  const { users, gyms, packages, profiles } = fixtures;

  // ---- Boot the real server (listens on TEST_PORT) ----
  console.log(`=== Booting backend on :${process.env.PORT} ===`);
  require('../src/server.js');
  for (let i = 0; i < 30; i++) {
    const ok = await new Promise((resolve) => {
      http.get({ host: 'localhost', port: Number(process.env.PORT), path: '/', timeout: 2000 }, (resp) => {
        resp.resume(); resolve(true);
      }).on('error', () => resolve(false));
    });
    if (ok) break;
    await new Promise((r) => setTimeout(r, 500));
  }

  const t = (k) => tokenByUser[k];

  // ---- Prune previous test runs so re-runs are idempotent (then re-seed
  //      exhausted allowance rows that were just removed). ----
  await pruneTestData(fixtures);

  // =====================================================================
  // FREEZE FLOW — Gym trainee (Trainee A / Gym A / Coach A / 6-month plan)
  // =====================================================================
  console.log('\n=== FREEZE: Trainee A (Gym A, 6-month plan, allowance=3) ===');

  let r = await api(t('traineeA'), 'GET', '/freeze/status');
  record('F1', 'Trainee A freeze status shows allowance 3 / remaining 3', r.status === 200 && r.body.allowance === 3 && r.body.remaining === 3, `allow=${r.body.allowance} rem=${r.body.remaining}`);

  r = await api(t('traineeA'), 'POST', '/freeze/request', { reason: 'سفر لمدة أسبوعين' });
  record('F2', 'Trainee A submits freeze request → 201', r.status === 201, `HTTP ${r.status}`);
  const freezeReqId = r.body?.id;
  record('F3', 'Request stored as pending', r.status === 201 && r.body?.status === 'pending', `status=${r.body?.status}`);

  r = await api(t('traineeA'), 'POST', '/freeze/request', { reason: 'تكرار' });
  record('F4', 'Duplicate pending request blocked (409)', expectStatus(r, 409).ok && r.body.code === 'DUPLICATE_PENDING_REQUEST', `code=${r.body.code}`);

  r = await api(t('ownerB'), 'GET', '/owner/freezes');
  record('F5', 'Owner B list does NOT contain Gym A request', r.status === 200 && !(r.body || []).some((f) => f.id === freezeReqId));
  r = await api(t('ownerB'), 'GET', `/owner/freezes/${freezeReqId}`);
  record('F6', 'Owner B cannot open Gym A freeze detail (denied)', r.status === 403 || r.status === 404, `HTTP ${r.status}`);
  r = await api(t('ownerB'), 'POST', `/owner/freezes/${freezeReqId}/approve`);
  record('F7', 'Owner B cannot approve Gym A freeze (denied/not found)', r.status === 403 || r.status === 404, `HTTP ${r.status}`);

  r = await api(t('ownerA'), 'GET', '/owner/freezes');
  record('F8', 'Owner A sees the pending request', r.status === 200 && (r.body || []).some((f) => f.id === freezeReqId));

  r = await api(t('ownerA'), 'GET', '/notifications');
  const ownerNotifs = (r.body?.notifications || r.body?.items || (Array.isArray(r.body) ? r.body : []));
  record('F9', 'Owner A received freeze request notification', ownerNotifs.some((n) => (n.metadata && String(n.metadata).includes('freeze_request')) || (n.title && n.title.includes('تجميد'))), `count=${ownerNotifs.length}`);

  r = await api(t('ownerA'), 'POST', `/owner/freezes/${freezeReqId}/approve`);
  record('F10', 'Owner A approves the freeze → active', r.status === 200 && r.body?.status === 'active', `status=${r.body?.status}`);

  r = await api(t('traineeA'), 'GET', '/freeze/status');
  record('F11', 'Trainee A is now Frozen (active freeze with end date)', r.status === 200 && r.body.currentFreezeStatus?.status === 'active' && !!r.body.currentFreezeStatus.endsAt, JSON.stringify(r.body.currentFreezeStatus || {}).slice(0, 140));
  const freezeEndsAt = r.body.currentFreezeStatus?.endsAt;
  record('F12', 'Freeze lasts 14 days', !!freezeEndsAt && Math.abs(new Date(freezeEndsAt) - new Date()) - 14 * DAY < DAY, `endsAt=${freezeEndsAt}`);
  record('F13', 'Allowance used=1 remaining=2 after approval', r.status === 200 && r.body.used === 1 && r.body.remaining === 2, `used=${r.body.used} rem=${r.body.remaining}`);

  // Coach visibility + notification.
  r = await api(t('coachA'), 'GET', '/coach/trainees');
  const coachRow = (r.body || []).find((row) => row.userId === users.traineeA.id);
  record('F14', 'Coach trainee list shows Frozen state', r.status === 200 && coachRow?.freezeState?.status === 'frozen', JSON.stringify(coachRow?.freezeState || 'none'));

  r = await api(t('coachA'), 'GET', '/notifications');
  const coachNotifs = (r.body?.notifications || r.body?.items || (Array.isArray(r.body) ? r.body : []));
  record('F15', 'Coach received freeze notification', coachNotifs.some((n) => n.title && n.title.includes('تجميد')), `count=${coachNotifs.length}`);

  // Already-frozen blocks a new request.
  r = await api(t('traineeA'), 'POST', '/freeze/request', { reason: 'محاولة ثانية' });
  record('F16', 'Already-frozen blocks a new freeze request (409)', r.status === 409 && r.body.code === 'ALREADY_FROZEN', `code=${r.body.code}`);

  // Early unfreeze works.
  r = await api(t('traineeA'), 'POST', `/freeze/${freezeReqId}/unfreeze`);
  record('F17', 'Early unfreeze succeeds', r.status === 200 && r.body?.status === 'ended' && r.body.endedNaturally === false, `status=${r.body?.status} natural=${r.body?.endedNaturally}`);

  // History remains + subscription returns to active.
  r = await api(t('traineeA'), 'GET', '/freeze/status');
  record('F18', 'Freeze cleared after unfreeze', r.status === 200 && r.body.currentFreezeStatus === null && r.body.used === 1, `used=${r.body.used}`);
  record('F19', 'Freeze history remains (early-ended)', r.status === 200 && r.body.history.some((h) => h.id === freezeReqId && h.endedNaturally === false), `historyCount=${r.body.history?.length}`);

  // =====================================================================
  // FREEZE — Independent trainee routes to SUPER OWNER
  // =====================================================================
  console.log('\n=== FREEZE: Independent trainee → Super Owner approver ===');
  r = await api(t('independent'), 'GET', '/freeze/status');
  record('F20', 'Independent trainee (12-month) allowance=5', r.status === 200 && r.body.allowance === 5, `allow=${r.body.allowance}`);
  r = await api(t('independent'), 'POST', '/freeze/request', { reason: 'ظروف خاصة' });
  record('F21', 'Independent trainee submits freeze → 201', r.status === 201, `HTTP ${r.status}`);
  const indepFreezeId = r.body?.id;
  record('F22', 'Independent freeze has NO gym (super_owner approver)', r.status === 201 && r.body.gymId === null, `gymId=${r.body?.gymId}`);

  // A gym owner must NOT be able to approve an independent request.
  r = await api(t('ownerA'), 'POST', `/owner/freezes/${indepFreezeId}/approve`);
  record('F23', 'Gym Owner cannot approve independent freeze (wrong approver)', r.status === 403 || r.status === 404, `HTTP ${r.status}`);

  // Super owner sees platform dashboard + approves.
  r = await api(t('superOwner'), 'GET', '/super-owner/freezes?status=pending');
  record('F24', 'Super Owner platform dashboard shows independent request', r.status === 200 && (r.body || []).some((f) => f.id === indepFreezeId));

  r = await api(t('superOwner'), 'POST', `/owner/freezes/${indepFreezeId}/approve`);
  record('F25', 'Super Owner approves independent freeze → active', r.status === 200 && r.body?.status === 'active', `status=${r.body?.status}`);

  r = await api(t('independent'), 'GET', '/freeze/status');
  record('F26', 'Independent trainee shows Frozen', r.status === 200 && r.body.currentFreezeStatus?.status === 'active');

  // Super owner may NOT approve a GYM trainee's freeze (rule names gym owner).
  r = await api(t('superOwner'), 'POST', `/owner/freezes/${freezeReqId}/approve`);
  record('F27', 'Super Owner CANNOT approve a gym trainee freeze (gym owner rules)', r.status === 403 || r.status === 404, `HTTP ${r.status}`);

  // Cleanup: end the independent freeze early too so later suites are clean.
  await api(t('independent'), 'POST', `/freeze/${indepFreezeId}/unfreeze`);

  // =====================================================================
  // FREEZE — Exhausted allowance + EXTRA PAID FREEZE (Trainee C, Gym A)
  // =====================================================================
  console.log('\n=== FREEZE: Trainee C — exhausted allowance + extra 14 EGP freeze ===');
  r = await api(t('traineeC'), 'GET', '/freeze/status');
  record('F28', 'Trainee C allowance exhausted (used=3 rem=0)', r.status === 200 && r.body.used === 3 && r.body.remaining === 0, `used=${r.body.used} rem=${r.body.remaining}`);
  record('F29', 'Trainee C sees extra-freeze availability', r.status === 200 && r.body.extraFreezeAvailable === true, `extraFreeze=${r.body.extraFreezeAvailable}`);

  r = await api(t('traineeC'), 'POST', '/freeze/request', { reason: 'رابع مرة' });
  record('F30', 'Exhausted allowance blocks a normal freeze (409)', r.status === 409 && r.body.code === 'FREEZE_ALLOWANCE_EXHAUSTED', `code=${r.body.code}`);

  r = await api(t('traineeC'), 'POST', '/freeze/extra-payment', { reason: 'تجميد إضافي مدفوع', paymentMethod: 'vodafone_cash' });
  record('F31', 'Extra paid freeze request accepted (201)', r.status === 201, `HTTP ${r.status} ${JSON.stringify(r.body).slice(0, 100)}`);
  const extraFreezeId = r.body?.freezeId;
  const extraPaymentId = r.body?.paymentRequestId;

  r = await api(t('traineeC'), 'POST', '/freeze/extra-payment', { reason: 'تكرار إضافي' });
  record('F32', 'Duplicate extra-freeze request blocked (409)', r.status === 409, `HTTP ${r.status}`);

  const extraDb = await prisma.subscriptionFreeze.findUnique({ where: { id: extraFreezeId } });
  const paymentDb = await prisma.paymentRequest.findUnique({ where: { id: extraPaymentId } });
  record('F33', 'PaymentRequest exists, amount=14, linked to freeze', !!paymentDb && paymentDb.amount === 14 && extraDb?.extraPaymentRequestId === extraPaymentId && extraDb?.isExtra === true, `amount=${paymentDb?.amount} linked=${extraDb?.extraPaymentRequestId === extraPaymentId}`);

  r = await api(t('ownerA'), 'POST', `/owner/freezes/${extraFreezeId}/approve`);
  record('F34', 'Owner A approves extra freeze → active + payment approved', r.status === 200 && r.body?.status === 'active' && r.body?.extraPaymentRequest?.status === 'approved', `status=${r.body?.status} pay=${r.body?.extraPaymentRequest?.status}`);
  const paymentDb2 = await prisma.paymentRequest.findUnique({ where: { id: extraPaymentId } });
  record('F35', 'PaymentRequest record shows approved (transaction audit)', paymentDb2?.status === 'approved', `payStatus=${paymentDb2?.status}`);

  r = await api(t('traineeC'), 'GET', '/freeze/status');
  record('F36', 'Trainee C is Frozen with isExtra=true', r.status === 200 && r.body.currentFreezeStatus?.isExtra === true, JSON.stringify(r.body.currentFreezeStatus || {}).slice(0, 120));

  await api(t('traineeC'), 'POST', `/freeze/${extraFreezeId}/unfreeze`);

  // =====================================================================
  // FREEZE — NATURAL EXPIRY simulation (14-day end)
  // =====================================================================
  console.log('\n=== FREEZE: Natural expiry after 14 days (scheduler job) ===');
  r = await api(t('traineeB'), 'GET', '/freeze/status');
  record('F37', 'Trainee B (3-month) allowance=1', r.status === 200 && r.body.allowance === 1, `allow=${r.body.allowance}`);
  r = await api(t('traineeB'), 'POST', '/freeze/request', { reason: 'اختبار الانتهاء الطبيعي' });
  const traineeBFrozen = r.status === 201;
  const freezeBId = r.body?.id;
  record('F38', 'Trainee B submits freeze (201)', traineeBFrozen, `HTTP ${r.status}`);
  r = await api(t('ownerB'), 'POST', `/owner/freezes/${freezeBId}/approve`);
  record('F39', 'Owner B approves Trainee B freeze', r.status === 200 && r.body?.status === 'active', `status=${r.body?.status}`);

  // Back-date the freeze to have "expired" 1 day ago, then run the scheduler.
  const expiredEnd = new Date(Date.now() - DAY);
  const backFrozenAt = new Date(Date.now() - 15 * DAY);
  await prisma.subscriptionFreeze.update({ where: { id: freezeBId }, data: { frozenAt: backFrozenAt, endsAt: expiredEnd } });
  const scheduler = require('../src/services/scheduler.service');
  const naturalResult = await scheduler.processExpiredFreezes();
  record('F40', 'Scheduler ends the expired freeze naturally', naturalResult.processed >= 1, JSON.stringify(naturalResult));

  const freezeBAfter = await prisma.subscriptionFreeze.findUnique({ where: { id: freezeBId } });
  record('F41', 'Freeze stores endedNaturally=true + endedAt', freezeBAfter?.status === 'ended' && freezeBAfter?.endedNaturally === true && !!freezeBAfter?.endedAt, `status=${freezeBAfter?.status} natural=${freezeBAfter?.endedNaturally}`);

  r = await api(t('traineeB'), 'GET', '/freeze/status');
  record('F42', 'Trainee B freeze cleared; subscription returns to active', r.status === 200 && r.body.currentFreezeStatus === null && r.body.used === 1, `used=${r.body.used}`);

  // =====================================================================
  // FREEZE — Monthly plan eligibility (unit-level via service)
  // =====================================================================
  console.log('\n=== FREEZE: Monthly plan eligibility ===');
  const freezeService = require('../src/services/freeze.service');
  const basicEligible = await freezeService.isPlanEligible({ id: 'pkg-test-basic-monthly', months: 1, price: 500, features: [], isActive: true });
  const premiumEligible = await freezeService.isPlanEligible({ id: 'pkg-test-premium-monthly', months: 1, price: 800, features: ['freeze'], isActive: true });
  record('F43', 'Basic monthly plan NOT eligible for freeze', basicEligible === false, `basic=${basicEligible}`);
  record('F44', 'Premium (highest-tier) monthly plan eligible', premiumEligible === true, `premium=${premiumEligible}`);

  // =====================================================================
  // ANNOUNCEMENTS — platform-wide + gym-scoped + inbox + read state
  // =====================================================================
  console.log('\n=== ANNOUNCEMENTS: Super Owner platform + Owner gym scoping ===');

  // Super Owner creates a platform-wide announcement.
  r = await api(t('superOwner'), 'POST', '/announcements', { title: 'صيانة المنصة الليلة', body: 'ستجرى صيانة المنصة من 11م حتى 2ص', type: 'maintenance' });
  record('A1', 'Super Owner creates platform-wide announcement (201)', r.status === 201 && r.body?.id && r.body.gymId === null, `HTTP ${r.status} gymId=${r.body?.gymId}`);
  const platformAnnId = r.body?.id;

  // Super Owner targets a role (trainees only).
  r = await api(t('superOwner'), 'POST', '/announcements', { title: 'ميزة جديدة', body: 'أطلقنا ميزة تتبع تمارين جديدة', targetRole: 'trainee' });
  record('A2', 'Super Owner role-targeted announcement (trainee)', r.status === 201 && r.body?.targetRole === 'trainee', `targetRole=${r.body?.targetRole}`);

  // Owner creates an announcement for OWN gym A.
  r = await api(t('ownerA'), 'POST', '/announcements', { title: 'الجيم مقفول غداً', body: 'الجيم سيكون مغلقاً غداً لصيانة', gymId: gyms.gymA.id });
  record('A3', 'Owner A creates gym-scoped announcement (201)', r.status === 201 && r.body?.gymId === gyms.gymA.id, `gymId=${r.body?.gymId}`);
  const gymAnnId = r.body?.id;

  // Owner A must NOT target Gym B.
  r = await api(t('ownerA'), 'POST', '/announcements', { title: 'هجوم', body: 'محاولة استهداف جيم آخر', gymId: gyms.gymB.id });
  record('A4', 'Owner A CANNOT target Gym B (403)', r.status === 403, `HTTP ${r.status}`);

  // Owner A cannot create a platform-wide announcement (gymId required).
  r = await api(t('ownerA'), 'POST', '/announcements', { title: 'بلا نطاق', body: 'محاولة إعلان عام' });
  record('A5', 'Owner cannot create platform-wide announcement (400)', r.status === 400, `HTTP ${r.status}`);

  // Gym B cannot see/manage Gym A announcements.
  r = await api(t('ownerB'), 'GET', '/announcements');
  const ownerBList = r.body || [];
  record('A6', 'Owner B management list does NOT contain Gym A announcement', r.status === 200 && !ownerBList.some((a) => a.id === gymAnnId));
  r = await api(t('ownerB'), 'PUT', `/announcements/${gymAnnId}`, { title: 'اختراق', body: 'غير مسموح' });
  record('A7', 'Owner B cannot edit Gym A announcement (403)', r.status === 403, `HTTP ${r.status}`);

  // Trainee A (in Gym A) inbox receives platform-wide + gym A announcements.
  r = await api(t('traineeA'), 'GET', '/announcements/inbox');
  const inboxA = r.body || [];
  record('A8', 'Trainee A inbox has platform-wide announcement', r.status === 200 && inboxA.some((a) => a.id === platformAnnId), `count=${inboxA.length}`);
  record('A9', 'Trainee A inbox has Gym A announcement', r.status === 200 && inboxA.some((a) => a.id === gymAnnId));

  // Trainee B (in Gym B) must NOT see Gym A announcement, but sees platform one.
  r = await api(t('traineeB'), 'GET', '/announcements/inbox');
  const inboxB = r.body || [];
  record('A10', 'Trainee B DOES NOT see Gym A announcement (gym isolation)', r.status === 200 && !inboxB.some((a) => a.id === gymAnnId));
  record('A11', 'Trainee B sees the platform-wide announcement', r.status === 200 && inboxB.some((a) => a.id === platformAnnId));

  // Read/unread counts.
  r = await api(t('traineeA'), 'GET', '/announcements/inbox/unread-count');
  record('A12', 'Trainee A unread count > 0 before reading', r.status === 200 && r.body.unread > 0, `unread=${r.body.unread}`);
  const unreadBefore = r.body.unread;

  // Mark one as read.
  r = await api(t('traineeA'), 'POST', `/announcements/inbox/${gymAnnId}/read`);
  record('A13', 'Mark Gym A announcement as read', r.status === 200 && r.body?.isRead === true, `HTTP ${r.status}`);

  r = await api(t('traineeA'), 'GET', '/announcements/inbox');
  const inboxA2 = r.body || [];
  const sw = inboxA2.find((a) => a.id === gymAnnId);
  record('A14', 'Read state persisted after refresh (persistence)', sw?.isRead === true, `isRead=${sw?.isRead}`);

  r = await api(t('traineeA'), 'GET', '/announcements/inbox/unread-count');
  record('A15', 'Unread count decreased after marking read', r.status === 200 && r.body.unread < unreadBefore, `unread=${r.body.unread} before=${unreadBefore}`);

  // Unauthorized user cannot access the super-owner management endpoint (coach).
  r = await api(t('coachA'), 'GET', '/super-owner/freezes');
  record('A16', 'Coach cannot access Super Owner platform dashboard (403)', r.status === 403, `HTTP ${r.status}`);

  // Announcement data persists (re-fetch from DB).
  const persistingAnn = await prisma.announcement.findUnique({ where: { id: platformAnnId } });
  record('A17', 'Announcement persists in database', !!persistingAnn && persistingAnn.title.includes('صيانة'), `title=${persistingAnn?.title}`);

  // Read statistics (management endpoint).
  r = await api(t('ownerA'), 'GET', `/announcements/${gymAnnId}/stats`);
  record('A18', 'Announcement stats endpoint returns read/delivery counts', r.status === 200 && typeof r.body?.recipients === 'number' && typeof r.body?.readCount === 'number', JSON.stringify(r.body || {}).slice(0, 120));

  // Pagination works on the inbox.
  const totalInboxA = (await api(t('traineeA'), 'GET', '/announcements/inbox')).body?.length || 0;
  r = await api(t('traineeA'), 'GET', '/announcements/inbox?limit=1&page=1');
  record('A19', 'Inbox pagination works (limit=1 → 1 item)', r.status === 200 && (r.body || []).length === 1, `got=${(r.body || []).length}`);

  // Gym B owner can see PLUS use their OWN announcements (create/list).
  r = await api(t('ownerB'), 'POST', '/announcements', { title: 'ترحيب جيم B', body: 'أهلاً بكم في جيم B', gymId: gyms.gymB.id });
  const gymBAnn = r.body;
  r = await api(t('ownerB'), 'GET', '/announcements');
  record('A20', 'Owner B can manage own gym announcements', r.status === 200 && (r.body || []).some((a) => a.id === gymBAnn?.id));

  // =====================================================================
  // FINAL SUMMARY
  // =====================================================================
  console.log('\n' + '='.repeat(90));
  console.log('SPRINT 18 E2E SUMMARY');
  console.log('='.repeat(90));
  console.log(`Total checks: ${results.length}  |  PASSED: ${passed}  |  FAILED: ${failed}`);
  const failedRows = results.filter((x) => !x.ok);
  if (failedRows.length) {
    console.log('\nFAILED CHECKS:');
    failedRows.forEach((f) => console.log(`  ☐ #${f.id} ${f.name} — ${f.detail}`));
  }

  try { await prisma.$disconnect(); } catch (e) {}
  process.exit(failed === 0 ? 0 : 1);
}

main().catch((e) => {
  console.error('E2E RUNNER ERROR', e);
  try { prisma.$disconnect(); } catch (err) {}
  process.exit(2);
});