// DB introspection helper for the Freeze/Announcement implementation task.
const { PrismaClient } = require('@prisma/client');
const p = new PrismaClient();

async function main() {
  const packages = await p.subscriptionPackage.findMany({
    orderBy: { price: 'asc' },
    select: { id: true, name: true, nameAr: true, months: true, price: true, hasCoach: true, features: true, isActive: true },
  });
  console.log('=== PACKAGES ===');
  console.log(JSON.stringify(packages, null, 2));

  const users = await p.user.findMany({
    select: { id: true, name: true, email: true, role: true, ownerApproved: true, supabaseId: true },
    orderBy: { createdAt: 'desc' },
    take: 30,
  });
  console.log('=== USERS (last 30) ===');
  console.log(JSON.stringify(users, null, 2));

  const gyms = await p.gym.findMany({ select: { id: true, name: true, code: true, ownerId: true, isActive: true } });
  console.log('=== GYMS ===');
  console.log(JSON.stringify(gyms, null, 2));

  const freezes = await p.subscriptionFreeze.count();
  const announcements = await p.announcement.count();
  const subs = await p.subscription.count();
  console.log('counts:', JSON.stringify({ freezes, announcements, subs }));

  const trainees = await p.traineeProfile.findMany({
    select: { id: true, userId: true, subscriptions: { take: 1, orderBy: { createdAt: 'desc' }, select: { id: true, package: { select: { id: true, months: true, name: true } }, isActive: true, endsAt: true } } },
    take: 20,
  });
  console.log('=== TRAINEE PROFILES ===');
  console.log(JSON.stringify(trainees, null, 2));
  await p.$disconnect();
}

main().catch((e) => { console.error('ERR', e.message); process.exit(1); });