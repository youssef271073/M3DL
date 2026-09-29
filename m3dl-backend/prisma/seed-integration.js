#!/usr/bin/env node
/**
 * Task 6 — Realistic integration-test seed.
 *
 * Creates two gyms (A and B), each with:
 *   - 1 owner, 2 coaches, 3 trainees
 *   - a coach↔trainee conversation
 *   - 2 payment requests (1 pending, 1 approved) per gym
 *   - 1 active + 1 expired subscription per gym
 *
 * Idempotent (safe to re-run). Usage: node prisma/seed-integration.js
 */
const path = require('path');
require(path.join(__dirname, '..', 'node_modules', 'dotenv')).config({ path: path.join(__dirname, '..', '.env') });
const { PrismaClient } = require('@prisma/client');
const prisma = new PrismaClient();
const PASSWORD = '123456'; // placeholder (Supabase is the real auth source)
const MONTHS_MS = 30 * 24 * 60 * 60 * 1000;

async function upsertUser(email, name, role) {
  // bcrypt is NOT installed in this repo (auth is via Supabase). Store a
  // stable placeholder; these fixtures feed API tests whose auth goes through
  // the Supabase bridge, not direct password comparison against this field.
  const hash = `sha-fake:${PASSWORD}`;
  return prisma.user.upsert({
    where: { email },
    update: {},
    create: { email, name, role, password: hash, isEmailVerified: true, ownerApproved: true },
  });
}

async function addMonths(date, m) {
  const d = new Date(date);
  d.setMonth(d.getMonth() + m);
  return d;
}

async function addCoach({ gym, email, name }) {
  const u = await upsertUser(email, name, 'coach');
  const coach = await prisma.coachProfile.upsert({
    where: { userId: u.id },
    update: {},
    create: { userId: u.id },
  });
  await prisma.gymCoach.upsert({
    where: { gymId_coachId: { gymId: gym.id, coachId: coach.id } },
    update: {},
    create: { gymId: gym.id, coachId: coach.id },
  });
  return { user: u, coach };
}

async function addTrainee({ gym, coach, email, name }) {
  const u = await upsertUser(email, name, 'trainee');
  const trainee = await prisma.traineeProfile.upsert({
    where: { userId: u.id },
    update: {},
    create: { userId: u.id, goal: 'muscle', experience: 'intermediate', weightKg: 75, heightCm: 175 },
  });
  await prisma.gymTrainee.upsert({
    where: { gymId_traineeId: { gymId: gym.id, traineeId: trainee.id } },
    update: {},
    create: { gymId: gym.id, traineeId: trainee.id },
  });
  if (coach) {
    await prisma.coachTrainee.upsert({
      where: { coachId_traineeId: { coachId: coach.id, traineeId: trainee.id } },
      update: {},
      create: { coachId: coach.id, traineeId: trainee.id, status: 'active' },
    });
  }
  return { user: u, trainee };
}

async function main() {
  console.log('🌱 Seeding integration fixtures (2 gyms)...');
  const now = new Date();

  // A super_owner (scope bypass target). Auth via Supabase in real runs.
  await prisma.user.upsert({
    where: { email: 'superowner@m3dl.com' },
    update: {},
    create: { email: 'superowner@m3dl.com', name: 'Super Owner', role: 'super_owner', password: 'sha-fake:123456', isEmailVerified: true, ownerApproved: true },
  });

  // Gym A is owned by the REACHABLE test owner (owner.test@m3dl.com) so API
  // integration tests can exercise the owner paths. Gym B owned by ownerb.
  const ownerA = await upsertUser('owner.test@m3dl.com', 'Owner Test', 'owner');
  const ownerB = await upsertUser('ownerb@m3dl.com', 'Owner B', 'owner');
  // Owners must be approved to pass requireApprovedOwner middleware.
  await prisma.user.update({ where: { id: ownerA.id }, data: { ownerApproved: true } });
  await prisma.user.update({ where: { id: ownerB.id }, data: { ownerApproved: true } });

  for (const [code, name, key] of [['GYMA001', 'Gym A', 'a'], ['GYMB001', 'Gym B', 'b']]) {
    const owner = key === 'a' ? ownerA : ownerB;
    const gym = await prisma.gym.upsert({
      where: { code },
      update: { ownerId: owner.id },
      create: { code, name, ownerId: owner.id, isActive: true, address: 'Cairo', phone: `0100${key}` },
    });

    const coaches = [];
    for (let i = 1; i <= 2; i++) {
      coaches.push(await addCoach({ gym, email: `coach${key}${i}@m3dl.com`, name: `Coach ${key}${i}` }));
    }

    const trainees = [];
    for (let i = 1; i <= 3; i++) {
      trainees.push(await addTrainee({ gym, coach: coaches[0].coach, email: `train${key}${i}@m3dl.com`, name: `Trainee ${key}${i}` }));
    }

    const conv = await prisma.conversation.create({
      data: {
        type: 'DIRECT_CHAT',
        participants: { create: [
          { userId: coaches[0].user.id, permission: 'WRITE' },
          { userId: trainees[0].user.id, permission: 'WRITE' },
        ] },
      },
    });
    await prisma.chatMessage.create({
      data: { conversationId: conv.id, senderId: coaches[0].user.id, receiverId: trainees[0].user.id, message: `Hi from ${name}` },
    });

    const pkg = await prisma.subscriptionPackage.upsert({
      where: { id: `pkg-${key}` },
      update: {},
      create: { id: `pkg-${key}`, name: `Package ${key}`, months: 1, price: 500, hasCoach: false, isActive: true },
    });

    const pending = await prisma.paymentRequest.create({
      data: { traineeId: trainees[0].trainee.id, packageId: pkg.id, amount: 500, status: 'pending', tempAccessUntil: new Date(now.getTime() + 2 * 24 * 60 * 60 * 1000) },
    });
    await prisma.paymentRequest.create({
      data: { traineeId: trainees[1].trainee.id, packageId: pkg.id, amount: pkg.price, status: 'approved', reviewedById: owner.id, reviewedAt: now },
    });

    await prisma.subscription.create({
      data: { traineeId: trainees[0].trainee.id, packageId: pkg.id, startsAt: now, endsAt: await addMonths(now, 1), isActive: true, paymentRequestId: pending.id },
    });
    await prisma.subscription.create({
      data: { traineeId: trainees[1].trainee.id, packageId: pkg.id, startsAt: new Date(now.getTime() - 2 * MONTHS_MS), endsAt: new Date(now.getTime() - MONTHS_MS), isActive: false },
    });

    console.log(`  ✔ ${name}: 1 owner, ${coaches.length} coaches, ${trainees.length} trainees, conversation, payments, subs`);
  }

  console.log('✅ Seeding complete.');
  await prisma.$disconnect();
}

main().catch((e) => { console.error(e); prisma.$disconnect(); process.exit(1); });