// Quick debug: are freeze notifications persisted for the test users?
const { PrismaClient } = require('@prisma/client');
const p = new PrismaClient();
(async () => {
  const rows = await p.notification.findMany({
    where: { userId: { in: ['ownerA', 'coachA'] } },
  });
  console.log('STUB');
  const notifs = await p.notification.findMany({ orderBy: { createdAt: 'desc' }, take: 15, select: { id: true, userId: true, title: true, category: true, metadata: true } });
  console.log(JSON.stringify(notifs, null, 2));
  await p.$disconnect();
})();