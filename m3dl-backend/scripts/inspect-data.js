#!/usr/bin/env node
// Inspect seeded/real data to design integration tests.
require('dotenv').config({ path: __dirname + '/.env' });
const { PrismaClient } = require('@prisma/client');
const p = new PrismaClient();
(async () => {
  const sols = await p.user.findMany({ where: { role: 'super_owner' }, select: { email: true, id: true } });
  const owners = await p.user.findMany({ where: { role: 'owner' }, select: { email: true, id: true } });
  const coaches = await p.user.findMany({ where: { role: 'coach' }, select: { email: true, id: true } });
  const trainees = await p.user.findMany({ where: { role: 'trainee' }, select: { email: true, id: true } });
  const gyms = await p.gym.findMany({ select: { id: true, code: true, name: true, ownerId: true } });
  const gymTrainees = await p.gymTrainee.findMany({ select: { gymId: true, traineeId: true } });
  const relations = await p.coachTrainee.findMany({ where: { status: 'active' }, select: { coachId: true, traineeId: true } });

  console.log('super_owners:', JSON.stringify(sols));
  console.log('owners:', JSON.stringify(owners));
  console.log('coaches(count):', coaches.length);
  console.log('trainees(count):', trainees.length);
  console.log('gyms:', JSON.stringify(gyms));
  const gymCoaches = await p.gymCoach.findMany({ select: { gymId: true, coachId: true } });
  console.log('gymTrainees(count):', gymTrainees.length);
  console.log('gymCoaches(count):', gymCoaches.length);
  console.log('active coachTrainee relations(count):', relations.length);
  const ownerTest = await p.user.findUnique({ where: { email: 'owner.test@m3dl.com' } });
  const ownerTestGyms = ownerTest ? await p.gym.findMany({ where: { ownerId: ownerTest.id }, select: { id: true, code: true } }) : [];
  const countByGym = {};
  for (const g of ownerTestGyms) {
    countByGym[g.code] = await p.gymTrainee.count({ where: { gymId: g.id } });
  }
  console.log('owner.test gyms + trainee counts:', JSON.stringify(countByGym));
  await p.$disconnect();
})().catch((e) => { console.error(e.message); process.exit(1); });