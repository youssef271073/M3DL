/**
 * Sprint 18 E2E — Test fixture seeder (Freeze + Announcements).
 *
 * Creates an isolated, deterministic set of test entities in the local
 * database so the E2E suite can verify the REAL user journeys. Idempotent —
 * safe to re-run. Uses fixed emails with a `.test` suffix domain so these
 * fixtures can never collide with real accounts.
 *
 * Test accounts:
 *   super_owner  super@m3dl.test      + platform admin
 *   owner A      ownerA@m3dl.test     + Gym A
 *   owner B      ownerB@m3dl.test     + Gym B
 *   coach A      coachA@m3dl.test     + Gym A coach
 *   trainee A    traineeA@m3dl.test   + Gym A + coach A + 6-month sub
 *   trainee B    traineeB@m3dl.test   + Gym B + 3-month sub (isolation)
 *   trainee C    traineeC@m3dl.test   + Gym A + 6-month, allowance EXHAUSTED
 *   independent  independent@m3dl.test + no gym + 12-month sub (Super Owner approves)
 */
const crypto = require('crypto');
const { PrismaClient } = require('@prisma/client');
const prisma = new PrismaClient();

const TEST_SUFFIX = '@m3dl.test';
const sha256 = (s) => crypto.createHash('sha256').update(String(s)).digest('hex');

function addMonths(date, months) {
  const d = new Date(date);
  const day = d.getDate();
  d.setMonth(d.getMonth() + months);
  if (d.getDate() !== day) d.setDate(0);
  return d;
}

async function upsertUser({ email, name, role, password = 'TestPass123!', ownerApproved = false }) {
  const existing = await prisma.user.findUnique({ where: { email } });
  if (existing) return existing;
  return prisma.user.create({
    data: { email, name, role, password, ownerApproved, acceptedTerms: true, supabaseId: `sb-test-${sha256(email).slice(0, 16)}` },
  });
}

/** Create/refresh test packages (kept apart from production packages). */
async function ensurePackages() {
  const defs = [
    { id: 'pkg-test-basic-monthly', name: 'Monthly Basic (test)', months: 1, price: 500, features: [] },
    { id: 'pkg-test-premium-monthly', name: 'Monthly Premium (test)', months: 1, price: 800, features: ['freeze'] },
    { id: 'pkg-test-three-month', name: '3 Months (test)', months: 3, price: 1400, features: ['freeze'] },
    { id: 'pkg-test-six-month', name: '6 Months (test)', months: 6, price: 2600, features: ['freeze'] },
    { id: 'pkg-test-twelve-month', name: '12 Months (test)', months: 12, price: 4800, features: ['freeze'] },
  ];
  const out = {};
  for (const d of defs) {
    out[d.id] = await prisma.subscriptionPackage.upsert({
      where: { id: d.id },
      create: { id: d.id, name: d.name, months: d.months, price: d.price, features: d.features, isActive: true },
      update: { name: d.name, months: d.months, price: d.price, features: d.features, isActive: true },
    });
  }
  return out;
}

async function ensureGym(owner, code, name) {
  const existing = await prisma.gym.findUnique({ where: { code } });
  if (existing) return existing;
  return prisma.gym.create({ data: { code, name, ownerId: owner.id, isActive: true, websiteVisible: false } });
}

async function ensureActiveSubscription(traineeProfileId, packageId) {
  const active = await prisma.subscription.findFirst({ where: { traineeId: traineeProfileId, isActive: true } });
  if (active) return active;
  const startsAt = new Date();
  return prisma.subscription.create({
    data: { traineeId: traineeProfileId, packageId, startsAt, endsAt: addMonths(startsAt, 6), isActive: true },
  });
}

async function seedFixtures() {
  const packages = await ensurePackages();

  // ---- Users ----
  const superOwner = await upsertUser({ email: 'super' + TEST_SUFFIX, name: 'Super Owner Test', role: 'super_owner' });
  const ownerA = await upsertUser({ email: 'ownerA' + TEST_SUFFIX, name: 'Owner A Test', role: 'owner', ownerApproved: true });
  const ownerB = await upsertUser({ email: 'ownerB' + TEST_SUFFIX, name: 'Owner B Test', role: 'owner', ownerApproved: true });
  const coachA = await upsertUser({ email: 'coachA' + TEST_SUFFIX, name: 'Coach A Test', role: 'coach' });
  const traineeA = await upsertUser({ email: 'traineeA' + TEST_SUFFIX, name: 'Trainee A Test', role: 'trainee' });
  const traineeB = await upsertUser({ email: 'traineeB' + TEST_SUFFIX, name: 'Trainee B Test', role: 'trainee' });
  const traineeC = await upsertUser({ email: 'traineeC' + TEST_SUFFIX, name: 'Trainee C Test', role: 'trainee' });
  const independent = await upsertUser({ email: 'independent' + TEST_SUFFIX, name: 'Independent Trainee Test', role: 'trainee' });

  // ---- Gyms ----
  const gymA = await ensureGym(ownerA, 'TEST-GYM-A', 'اختبار جيم A');
  const gymB = await ensureGym(ownerB, 'TEST-GYM-B', 'اختبار جيم B');

  // ---- Profiles ----
  const traineeProfileA = await prisma.traineeProfile.upsert({ where: { userId: traineeA.id }, create: { userId: traineeA.id, age: 25, goal: 'muscle_gain' }, update: {} });
  const traineeProfileB = await prisma.traineeProfile.upsert({ where: { userId: traineeB.id }, create: { userId: traineeB.id, age: 27, goal: 'fat_loss' }, update: {} });
  const traineeProfileC = await prisma.traineeProfile.upsert({ where: { userId: traineeC.id }, create: { userId: traineeC.id, age: 30, goal: 'strength' }, update: {} });
  const independentProfile = await prisma.traineeProfile.upsert({ where: { userId: independent.id }, create: { userId: independent.id, age: 22, goal: 'general_fitness' }, update: {} });

  const coachProfileA = await prisma.coachProfile.upsert({
    where: { userId: coachA.id },
    create: { userId: coachA.id, specialization: 'strength', maxTrainees: 30 },
    update: {},
  });

  // ---- Links ----
  await prisma.gymTrainee.upsert({
    where: { gymId_traineeId: { gymId: gymA.id, traineeId: traineeProfileA.id } },
    create: { gymId: gymA.id, traineeId: traineeProfileA.id },
    update: {},
  });
  await prisma.gymTrainee.upsert({
    where: { gymId_traineeId: { gymId: gymA.id, traineeId: traineeProfileC.id } },
    create: { gymId: gymA.id, traineeId: traineeProfileC.id },
    update: {},
  });
  await prisma.gymTrainee.upsert({
    where: { gymId_traineeId: { gymId: gymB.id, traineeId: traineeProfileB.id } },
    create: { gymId: gymB.id, traineeId: traineeProfileB.id },
    update: {},
  });
  await prisma.gymCoach.upsert({
    where: { gymId_coachId: { gymId: gymA.id, coachId: coachProfileA.id } },
    create: { gymId: gymA.id, coachId: coachProfileA.id },
    update: {},
  });
  await prisma.coachTrainee.upsert({
    where: { coachId_traineeId: { coachId: coachProfileA.id, traineeId: traineeProfileA.id } },
    create: { coachId: coachProfileA.id, traineeId: traineeProfileA.id, status: 'active' },
    update: { status: 'active' },
  });

  // ---- Subscriptions ----
  const subA = await ensureActiveSubscription(traineeProfileA.id, packages['pkg-test-six-month'].id);
  const subB = await ensureActiveSubscription(traineeProfileB.id, packages['pkg-test-three-month'].id);
  const subC = await ensureActiveSubscription(traineeProfileC.id, packages['pkg-test-six-month'].id);
  const subI = await ensureActiveSubscription(independentProfile.id, packages['pkg-test-twelve-month'].id);

  // ---- Trainee C: exhaust the 3-freeze allowance (6-month plan) ----
  const existingExhaust = await prisma.subscriptionFreeze.count({ where: { traineeId: traineeProfileC.id } });
  if (existingExhaust === 0) {
    for (let i = 0; i < 3; i++) {
      const s = addMonths(new Date(), -(i + 2));
      await prisma.subscriptionFreeze.create({
        data: {
          subscriptionId: subC.id,
          traineeId: traineeProfileC.id,
          requestedById: traineeC.id,
          gymId: gymA.id,
          status: 'ended',
          endedNaturally: true,
          durationDays: 14,
          frozenAt: s,
          endsAt: addMonths(s, 0.5),
          endedAt: addMonths(s, 0.5),
          freezeDate: s,
        },
      });
    }
  }

  return {
    packages,
    users: { superOwner, ownerA, ownerB, coachA, traineeA, traineeB, traineeC, independent },
    gyms: { gymA, gymB },
    profiles: { traineeProfileA, traineeProfileB, traineeProfileC, independentProfile, coachProfileA },
    subscriptions: { subA, subB, subC, subI },
  };
}

/** Pre-warm the JWT verification cache so these sessions authenticate WITHOUT
 *  hitting Supabase (the cache is the same in-process cache the server uses
 *  when this module runs in the SAME process as the booted server). */
async function prewarmSessions(cacheService, users) {
  const tokenByUser = {};
  for (const [key, user] of Object.entries(users)) {
    const token = `test-token-${key}-${sha256(user.email).slice(0, 12)}`;
    const tokenHash = sha256(token);
    await cacheService.set(`m3dl:jwt:${tokenHash}`, { id: user.supabaseId }, 3600, { jitter: false });
    tokenByUser[key] = token;
  }
  return tokenByUser;
}

module.exports = { seedFixtures, prewarmSessions, TEST_SUFFIX, sha256 };
if (require.main === module) {
  seedFixtures()
    .then((r) => {
      console.log('SEEDED OK', JSON.stringify(Object.keys(r.users)));
      prisma.$disconnect();
    })
    .catch((e) => { console.error('SEED FAILED', e); prisma.$disconnect(); process.exit(1); });
}