/**
 * Update test users to have isEmailVerified = true.
 * This is needed so E2E tests can log in with seed data accounts.
 */
const { PrismaClient } = require('@prisma/client');
const prisma = new PrismaClient();

async function main() {
  console.log('🔧 Updating test users for E2E testing...');

  const emails = [
    'owner.test@m3dl.com',
    'ahmed.samir@m3dl.com',
    'ali.salah@m3dl.com',
  ];

  for (const email of emails) {
    const user = await prisma.user.findUnique({ where: { email } });
    if (user) {
      await prisma.user.update({
        where: { email },
        data: { isEmailVerified: true },
      });
      console.log(`  ✅ ${email} → isEmailVerified = true`);
    } else {
      console.log(`  ⚠️  ${email} → not found in database`);
    }
  }

  console.log('✅ Done.');
}

main()
  .catch((e) => {
    console.error('❌ Error:', e);
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });