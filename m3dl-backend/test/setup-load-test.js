#!/usr/bin/env node
/**
 * Load-test data setup for k6.
 *
 * Creates (in this order):
 *   1. A cleanup pass — removes any previous `loadtest.*@m3dl.example` rows
 *      (Prisma + Supabase Auth) so the script is idempotent.
 *   2. 50 load-test users → 30 owners (approved), 10 coaches, 10 trainees —
 *      each with a REAL Supabase Auth account so a JWT access token can be
 *      issued (the backend verifies tokens via Supabase auth.getUser).
 *   3. 1 extra super_owner (used to verify /api/metrics).
 *   4. 1 test gym with 200 trainees (plain DB rows — no Supabase Auth needed
 *      because trainees never authenticate during load).
 *   5. Writes test/load-test-fixtures.json consumed by every k6 script.
 *
 * Usage:
 *   node test/setup-load-test.js
 *
 * Outputs:
 *   test/load-test-fixtures.json  — { users: [{ index, userId, role, token }], ... }
 */
const path = require('path');
const dotenv = require('dotenv');

dotenv.config({ path: path.join(__dirname, '..', '.env') });

const prisma = require('../src/config/prisma');
const supabaseAdmin = require('../src/auth/supabase-admin');

// ---------------------------------------------------------------------------
// Config
// ---------------------------------------------------------------------------

const FIXTURES_PATH = path.join(__dirname, 'load-test-fixtures.json');
const EMAIL_DOMAIN = '@m3dl.example';
const PASSWORD = 'LoadTest123!';
const ROLES = ['owner', 'coach', 'trainee'];

const COUNTS = {
  owners: 30,        // 30 load users use /api/owner/dashboard
  coaches: 10,       // 10 load users use /api/coach/dashboard
  trainees: 10,      // 10 load users use lighter /api/auth/me read
  superOwners: 1,    // 1 token for /api/metrics verification (not load)
  gymTrainees: 200,  // DB-only trainees linked to the main test gym
};

/** Every load-test email is `loadtest.<index>@m3dl.example`. */
function emailFor(index) {
  return `loadtest.${index}${EMAIL_DOMAIN}`;
}
// ---------------------------------------------------------------------------
// Cleanup — remove anything created by a previous run.
// ---------------------------------------------------------------------------

async function cleanup() {
  const allMatching = await prisma.user.findMany({
    where: { email: { endsWith: EMAIL_DOMAIN } },
    select: { id: true, supabaseId: true },
  });

  const userIds = allMatching.map((u) => u.id);
  const supabaseIds = allMatching.map((u) => u.supabaseId).filter(Boolean);

  if (userIds.length) {
    // FK-safe order: links → gyms → profiles → users
    const gyms = await prisma.gym.findMany({ where: { ownerId: { in: userIds } }, select: { id: true } });
    const gymIds = gyms.map((g) => g.id);

    const coaches = await prisma.coachProfile.findMany({ where: { userId: { in: userIds } }, select: { id: true } });
    const coachIds = coaches.map((c) => c.id);

    const trainees = await prisma.traineeProfile.findMany({ where: { userId: { in: userIds } }, select: { id: true } });
    const traineeIds = trainees.map((t) => t.id);

    if (traineeIds.length) {
      await prisma.gymTrainee.deleteMany({ where: { traineeId: { in: traineeIds } } });
    }
    if (coachIds.length) {
      await prisma.gymCoach.deleteMany({ where: { coachId: { in: coachIds } } });
      await prisma.coachTrainee.deleteMany({ where: { coachId: { in: coachIds } } });
    }
    if (gymIds.length) {
      await prisma.gym.deleteMany({ where: { id: { in: gymIds } } });
    }
    if (traineeIds.length) await prisma.traineeProfile.deleteMany({ where: { id: { in: traineeIds } } });
    if (coachIds.length) await prisma.coachProfile.deleteMany({ where: { id: { in: coachIds } } });

    await prisma.notificationPreference.deleteMany({ where: { userId: { in: userIds } } });
    await prisma.user.deleteMany({ where: { id: { in: userIds } } });
    console.log(`🧹 Prisma cleanup: removed ${userIds.length} user rows (${gymIds.length} gyms, ${traineeIds.length} trainee profiles).`);
  } else {
    console.log('🧹 Prisma cleanup: nothing to remove.');
  }

  // Supabase Auth cleanup (best-effort — tolerate 404s)
  for (const supabaseId of supabaseIds) {
    try {
      await withRetry(async () => {
        const { error } = await supabaseAdmin.auth.admin.deleteUser(supabaseId);
        if (error && error.status !== 404) throw new Error(error.message);
        await sleep(100);
      }, { label: `deleteUser(${supabaseId})`, retries: 3 });
    } catch (err) {
      console.warn(`  ⚠️  supabase cleanup ${supabaseId}: ${err.message}`);
    }
  }
  console.log(`🧹 Supabase cleanup: ${supabaseIds.length} auth users removed.`);
}

// ---------------------------------------------------------------------------
// Creation helpers (with retry + backoff for Supabase rate limits)
// ---------------------------------------------------------------------------

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

async function withRetry(fn, { label, retries = 5, baseDelayMs = 400 } = {}) {
  let attempt = 0;
  // eslint-disable-next-line no-constant-condition
  while (true) {
    try {
      return await fn();
    } catch (err) {
      attempt += 1;
      const isRateLimited =
        /rate limit|429|too many/i.test(err.message || '');
      if (attempt > retries || !isRateLimited) throw err;
      const backoff = baseDelayMs * 2 ** (attempt - 1);
      console.warn(`  ⏳ ${label} attempt ${attempt}/${retries} rate-limited — retrying in ${backoff}ms`);
      await sleep(backoff);
    }
  }
}

async function supabaseCreateUser(index) {
  const email = emailFor(index);
  return withRetry(async () => {
    const { data, error } = await supabaseAdmin.auth.admin.createUser({
      email,
      password: PASSWORD,
      email_confirm: true,
      user_metadata: { source: 'load-test' },
    });
    if (error) throw new Error(`Supabase createUser(${email}) failed: ${error.message}`);
    await sleep(120); // gentle pacing for auth.admin.createUser
    return data.user;
  }, { label: `createUser(${email})` });
}

async function supabaseSignIn(index) {
  return withRetry(async () => {
    const { data, error } = await supabaseAdmin.auth.signInWithPassword({
      email: emailFor(index),
      password: PASSWORD,
    });
    if (error) throw new Error(`SignIn(${index}) failed: ${error.message}`);
    await sleep(120); // gentle pacing for sign-ins
    return data.session.access_token;
  }, { label: `SignIn(${index})` });
}
// ---------------------------------------------------------------------------
// Main
// ---------------------------------------------------------------------------

async function main() {
  console.log('⚙️  Load-test data setup — starting');

  const { owners, coaches, trainees } = COUNTS;
  const loadTotal = owners + coaches + trainees;
  const start = Date.now();

  await cleanup();

  // 1. Create Supabase auth users + Prisma users for the load users + 1 super_owner.
  const supabaseIndexToUid = new Map();
  for (let index = 0; index < loadTotal + COUNTS.superOwners; index += 1) {
    const supUser = await supabaseCreateUser(index);
    supabaseIndexToUid.set(index, supUser.id);
  }

  // 2. Role assignment: 30 owners, 10 coaches, 10 trainees (in that order).
  const roleByIndex = [];
  for (let idx = 0; idx < owners; idx += 1) roleByIndex.push('owner');
  for (let idx = 0; idx < coaches; idx += 1) roleByIndex.push('coach');
  for (let idx = 0; idx < trainees; idx += 1) roleByIndex.push('trainee');

  const createdUsers = []; // { idx, uid, role }
  for (let idx = 0; idx < loadTotal; idx += 1) {
    const role = roleByIndex[idx];
    const user = await prisma.user.create({
      data: {
        supabaseId: supabaseIndexToUid.get(idx),
        email: emailFor(idx),
        password: 'load-test-placeholder',
        name: `Load User ${idx}`,
        role,
        isEmailVerified: true,
        acceptedTerms: true,
        ownerApproved: role === 'owner',
        ownerApprovedAt: role === 'owner' ? new Date() : null,
      },
      select: { id: true },
    });
    createdUsers.push({ idx, uid: user.id, role });
  }

  // super_owner (idx = loadTotal)
  const superOwnerUser = await prisma.user.create({
    data: {
      supabaseId: supabaseIndexToUid.get(loadTotal),
      email: emailFor(loadTotal),
      password: 'load-test-placeholder',
      name: 'Load Super Owner',
      role: 'super_owner',
      isEmailVerified: true,
      acceptedTerms: true,
      ownerApproved: true,
      ownerApprovedAt: new Date(),
    },
    select: { id: true },
  });
  console.log(`👤 Created ${loadTotal + 1} auth users (${owners} owners, ${coaches} coaches, ${trainees} trainees, 1 super_owner).`);
// 3. Coach + trainee profiles for the load users
  const coachProfiles = [];
  const traineeProfiles = [];
  for (const { uid, role } of createdUsers) {
    if (role === 'coach') {
      coachProfiles.push(
        await prisma.coachProfile.create({
          data: { userId: uid, verifiedCoach: true, specialization: 'Load Test' },
          select: { id: true, userId: true },
        }),
      );
    } else if (role === 'trainee') {
      traineeProfiles.push(
        await prisma.traineeProfile.create({
          data: { userId: uid, age: 25, weightKg: 70, heightCm: 175, goal: 'maintain' },
          select: { id: true, userId: true },
        }),
      );
    }
  }

  // 4. Gyms — every owner gets one; owner #0 gets the 200-trainee gym.
  const ownerUsers = createdUsers.filter((u) => u.role === 'owner');
  const gymByOwnerId = new Map();
  for (let i = 0; i < ownerUsers.length; i += 1) {
    const gym = await prisma.gym.create({
      data: {
        name: i === 0 ? 'M3DL Load Test Gym' : `M3DL Load Test Gym #${i + 1}`,
        code: `LOADTEST${String(i + 1).padStart(4, '0')}`,
        address: `Load Test Street ${i}`,
        ownerId: ownerUsers[i].uid,
      },
      select: { id: true },
    });
    gymByOwnerId.set(ownerUsers[i].uid, gym.id);
  }
  const mainGymId = gymByOwnerId.get(ownerUsers[0].uid);
  console.log(`🏋️  Created ${ownerUsers.length} gyms (main gym = ${mainGymId}).`);

  // Link coaches to gyms (rotate across all gyms for a realistic fan-out)
  const gymIds = [...gymByOwnerId.values()];
  const coachUsers = createdUsers.filter((u) => u.role === 'coach');
  for (let i = 0; i < coachUsers.length; i += 1) {
    const coachProfile = coachProfiles.find((c) => c.userId === coachUsers[i].uid);
    const gymId = gymIds[i % gymIds.length];
    if (coachProfile) {
      await prisma.gymCoach.create({ data: { gymId, coachId: coachProfile.id } });
    }
  }

  // 5. 200 trainees linked to the main gym (bulk inserts, no Supabase Auth).
  const seed = [];
  for (let i = 0; i < COUNTS.gymTrainees; i += 1) {
    seed.push({
      email: `loadtest.trainee.${String(i).padStart(3, '0')}${EMAIL_DOMAIN}`,
      password: 'load-test-placeholder',
      name: `Load Trainee ${i}`,
      role: 'trainee',
      isEmailVerified: true,
    });
  }
  await prisma.user.createMany({ data: seed });
  const traineeUserRows = await prisma.user.findMany({
    where: { email: { in: seed.map((s) => s.email) } },
    select: { id: true },
  });
  await prisma.traineeProfile.createMany({
    data: traineeUserRows.map((u) => ({ userId: u.id, age: 25 + (traineeUserRows.indexOf(u) % 20) })),
  });
  const traineeProfileRows = await prisma.traineeProfile.findMany({
    where: { userId: { in: traineeUserRows.map((u) => u.id) } },
    select: { id: true },
  });
  await prisma.gymTrainee.createMany({
    data: traineeProfileRows.map((tp) => ({ gymId: mainGymId, traineeId: tp.id })),
  });
  console.log(`👥 Created ${COUNTS.gymTrainees} trainees linked to main gym.`);
// 6. Issue real JWTs for the load users + super owner.
  const tokens = [];
  for (let idx = 0; idx < loadTotal; idx += 1) {
    const token = await supabaseSignIn(idx);
    const user = createdUsers.find((u) => u.idx === idx);
    tokens.push({ index: idx, userId: user.uid, role: user.role, token });
  }
  const superOwnerToken = await supabaseSignIn(loadTotal);

  // 7. Write fixtures for k6.
  const fs = require('fs');
  const fixtures = {
    generatedAt: new Date().toISOString(),
    baseUrl: process.env.LOAD_TEST_BASE_URL || `http://localhost:${process.env.PORT || 5000}`,
    gymId: mainGymId,
    traineeCount: COUNTS.gymTrainees,
    mainGymOwnerUserId: ownerUsers[0].uid,
    superOwner: { userId: superOwnerUser.id, token: superOwnerToken },
    users: tokens,
  };
  fs.writeFileSync(FIXTURES_PATH, JSON.stringify(fixtures, null, 2));
  console.log(`🗂  Fixtures written to ${FIXTURES_PATH}`);

  await prisma.$disconnect();
  console.log(`✅ Done in ${((Date.now() - start) / 1000).toFixed(1)}s`);
}

main()
  .then(() => process.exit(0))
  .catch(async (err) => {
    console.error('❌ setup-load-test failed:', err);
    await prisma.$disconnect().catch(() => {});
    process.exit(1);
  });