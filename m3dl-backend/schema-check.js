// Verify the Sprint 18 schema additions are visible to the Prisma client.
const { PrismaClient } = require('@prisma/client');
const p = new PrismaClient();

(async () => {
  const freezeSample = await p.subscriptionFreeze.create({
    data: {
      subscriptionId: 'no-such-sub', // will fail FK - verification only
    },
  });
})().catch((e) => {
  console.log('EXPECTED FK FAIL (verify path):', e.code === 'P2003' ? 'YES FK enforced' : e.message.slice(0, 80));
  p.$disconnect();
});