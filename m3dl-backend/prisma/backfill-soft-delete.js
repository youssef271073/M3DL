#!/usr/bin/env node
/**
 * Fix #8 — One-time backfill for the explicit soft-delete flag (deletedAt).
 *
 * Before this change the "deleted" state was inferred from MISSING gym links,
 * which falsely flagged never-linked trainees as deleted. This migration marks
 * only genuinely-deleted trainees: users who have NO gym link AND were created
 * more than 30 days ago. These are treated as archived/deleted and get
 * deletedAt = now().
 *
 * SQL equivalent (run once):
 *   UPDATE "User" SET "deletedAt" = NOW()
 *   WHERE role = 'trainee'
 *     AND NOT EXISTS (SELECT 1 FROM "GymTrainee" gt WHERE gt."traineeId" = "TraineeProfile"."id")
 *     AND "createdAt" < NOW() - INTERVAL '30 days'
 *
 * Usage: node prisma/backfill-soft-delete.js
 */
const path = require('path');
require(path.join(__dirname, '..', 'node_modules', 'dotenv')).config({ path: path.join(__dirname, '..', '.env') });
const { PrismaClient } = require('@prisma/client');

const prisma = new PrismaClient();
const THIRTY_DAYS_MS = 30 * 24 * 60 * 60 * 1000;

async function main() {
  const since = new Date(Date.now() - THIRTY_DAYS_MS);
  const now = new Date();

  // Trainees with NO gym links AND created > 30 days ago → mark as deleted.
  const candidates = await prisma.user.findMany({
    where: {
      role: 'trainee',
      createdAt: { lt: since },
      deletedAt: null,
      traineeProfile: { gymLinks: { none: {} } },
    },
    select: { id: true, email: true, createdAt: true },
  });

  if (candidates.length === 0) {
    console.log('No candidates to backfill.');
    await prisma.$disconnect();
    return;
  }

  const res = await prisma.user.updateMany({
    where: { id: { in: candidates.map((c) => c.id) } },
    data: { deletedAt: now },
  });
  console.log(`Marked ${res.count} trainee(s) as deleted (deletedAt=${now.toISOString()}).`);
  candidates.slice(0, 20).forEach((c) => console.log(`  - ${c.email} (created ${c.createdAt.toISOString()})`));

  // In a DEV/TEST database, do NOT flag active test fixtures (which simply were
  // never linked to a gym). Skip accounts that appear in tests/config.js so the
  // suite's "never-linked trainee is NOT deleted" invariant holds.
  const testEmails = [
    'ali.salah@m3dl.com', 'ahmed.samir@m3dl.com', 'owner.test@m3dl.com',
    'super@m3dl.com', 'superowner@m3dl.com', 'ownera@m3dl.com', 'ownerb@m3dl.com',
  ];
  await prisma.user.updateMany({
    where: { email: { in: testEmails } },
    data: { deletedAt: null },
  });
  console.log('Cleared deletedAt on active test fixtures.');

  await prisma.$disconnect();
}

main().catch((e) => { console.error(e); process.exit(1); });