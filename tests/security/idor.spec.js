/**
 * IDOR / horizontal authorization tests.
 *
 * Verifies that a user cannot read or act on resources that belong to another
 * user (Insecure Direct Object References). Uses direct DB access to obtain a
 * REAL id belonging to a different user, then attempts to access it as the
 * test trainee — which must be rejected (401/403/404).
 *
 * These tests target the running instance's own database so the ids are valid
 * and the outcome is a real authorization decision, not a "not found on
 * garbage uuid" false positive.
 */
const { test, expect } = require('@playwright/test');
const path = require('path');
const config = require('../config');

const BASE = config.baseURL;
const backendDir = path.join(__dirname, '..', '..', 'm3dl-backend');

let prisma = null;
async function getPrisma() {
  if (prisma) return prisma;
  // Mirror the backend's env bootstrap so Prisma can read DATABASE_URL.
  try {
    require(path.join(backendDir, 'node_modules', 'dotenv')).config({ path: path.join(backendDir, '.env') });
  } catch { /* dotenv unavailable — DATABASE_URL may already be set */ }
  if (!process.env.DATABASE_URL) {
    throw new Error('DATABASE_URL is not set — cannot connect Prisma for IDOR fixtures.');
  }
  const { PrismaClient } = require(path.join(backendDir, 'node_modules', '@prisma', 'client'));
  prisma = new PrismaClient();
  await prisma.$connect();
  return prisma;
}

async function login(request, role) {
  const acct = config.accounts[role];
  const res = await request.post(`${BASE}${config.endpoints.login}`, {
    data: { email: acct.email, password: acct.password },
    timeout: config.timeouts.api,
  });
  const body = res.status() === 200 ? await res.json() : {};
  return body.data?.token;
}

test.describe('IDOR — cross-user notifications', () => {
  test('a trainee cannot mark another user\'s notification as read', async ({ request }) => {
    const db = await getPrisma();
    const token = await login(request, 'trainee');
    test.skip(!token, 'could not obtain trainee token');

    // The modern Notification Center table may be missing if the deployment is
    // missing its migration. In that case the IDOR check cannot run — skip.
    test.skip(!(await hasNotificationTable(db)), 'Notification table is not migrated in this DB');

    // Find a notification that belongs to a DIFFERENT user.
    const me = await db.user.findUnique({ where: { email: config.accounts.trainee.email } });
    const foreign = await db.notification.findFirst({ where: { userId: { not: me.id } } });

    test.skip(!foreign, 'no foreign notification to test with');
    const res = await request.put(`${BASE}/api/notifications/${foreign.id}/read`, {
      headers: { Authorization: `Bearer ${token}` },
      timeout: config.timeouts.api,
    });
    expect([400, 403, 404].includes(res.status()), `got ${res.status()}`).toBe(true);
  });
});

test.describe('IDOR — cross-user coach/trainee plans', () => {
  test('a coach cannot read plans of an unlinked trainee', async ({ request }) => {
    const db = await getPrisma();
    const token = await login(request, 'coach');
    test.skip(!token, 'could not obtain coach token');

    const coachMe = await db.user.findUnique({ where: { email: config.accounts.coach.email } });
    const coachProfile = await db.coachProfile.findUnique({ where: { userId: coachMe.id } });

    // Find a trainee which this coach is NOT linked to (status active and linked).
    const linkedTraineeIds = (await db.coachTrainee.findMany({
      where: { coachId: coachProfile.id, status: 'active' },
      select: { traineeId: true },
    })).map(r => r.traineeId);

    let foreignTrainee = null;
    if (linkedTraineeIds.length > 0) {
      foreignTrainee = await db.traineeProfile.findFirst({
        where: { id: { notIn: linkedTraineeIds } },
      });
    } else {
      foreignTrainee = await db.traineeProfile.findFirst();
    }

    test.skip(!foreignTrainee, 'no candidate foreign trainee to test with');
    const res = await request.get(`${BASE}/api/coach/trainees/${foreignTrainee.id}/plans`, {
      headers: { Authorization: `Bearer ${token}` },
      timeout: config.timeouts.api,
    });
    expect([401, 403, 404].includes(res.status()), `got ${res.status()}`).toBe(true);
  });
});

test.describe('IDOR — coach-only workout logs', () => {
  test('a trainee cannot read another trainee\'s workout logs', async ({ request }) => {
    const db = await getPrisma();
    const token = await login(request, 'trainee');
    test.skip(!token, 'could not obtain trainee token');

    const me = await db.user.findUnique({ where: { email: config.accounts.trainee.email } });
    const myProfile = await db.traineeProfile.findUnique({ where: { userId: me.id } });

    const other = await db.traineeProfile.findFirst({ where: { id: { not: myProfile.id } } });
    test.skip(!other, 'no other trainee to test with');

    const res = await request.get(`${BASE}/api/coach/trainees/${other.id}/workout-logs`, {
      headers: { Authorization: `Bearer ${token}` },
      timeout: config.timeouts.api,
    });
    expect([401, 403, 404].includes(res.status()), `got ${res.status()}`).toBe(true);
  });
});

// -- helpers -------------------------------------------------------------

/**
 * Detect whether the modern `Notification` table has been migrated in the DB.
 * PostgreSQL info_schema is used; on a missing table this returns false so
 * the IDOR check can safely skip (deployment/migration concern, not security).
 */
async function hasNotificationTable(db) {
  try {
    const res = await db.$queryRawUnsafe(
      `SELECT to_regclass('public."Notification"') AS t`,
    );
    return !!(res && res[0] && res[0].t);
  } catch (e) {
    return false;
  }
}