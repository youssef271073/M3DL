// List local test-fixture accounts (used before cleanup).
const { PrismaClient } = require('@prisma/client');
const p = new PrismaClient();

(async () => {
  const users = await p.user.findMany({
    where: { email: { contains: 'm3dl.test.fix' } },
    select: { id: true, email: true, role: true, createdAt: true },
    orderBy: { createdAt: 'asc' },
  });
  console.log('test-fixture accounts:', users.length);
  users.forEach((u) => console.log(' -', u.email, '|', u.role, '|', u.id));

  const total = await p.user.count();
  console.log('total local users:', total);
  await p.$disconnect();
})().catch((e) => {
  console.error('ERR', e.message);
  process.exit(1);
});
