/**
 * Update test users to have isEmailVerified = true.
 * This is needed so E2E tests can log in with seed data accounts.
 * Run from the m3dl-backend directory.
 */
const { PrismaClient } = require('@prisma/client');
const path = require('path');

// Ensure we load .env from the backend directory
require('dotenv').config({ path: path.resolve(__dirname, '..', '.env') });

const prisma = new PrismaClient({
  datasources: {
    db: {
      url: process.env.DATABASE_URL,
    },
  },
});

async function main() {
  console.log('🔧 Updating test users for E2E testing...');
  console.log(`   Database: ${process.env.DATABASE_URL ? process.env.DATABASE_URL.substring(0, 50) + '...' : 'Not set'}`);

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
      console.log(`  ✅ ${email} → isEmailVerified = true (role: ${user.role})`);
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