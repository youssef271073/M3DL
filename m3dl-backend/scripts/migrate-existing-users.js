/**
 * Migration Script: Link existing Prisma users to Supabase Auth.
 *
 * Usage:
 *   node scripts/migrate-existing-users.js --dry-run
 *   node scripts/migrate-existing-users.js --execute
 *
 * Features:
 *   - Fully idempotent — safe to rerun
 *   - Resumable — continues from last processed user
 *   - Skips already migrated users (supabaseId IS NOT NULL)
 *   - Links existing Supabase users by email if found
 *   - Creates missing Supabase users
 *   - Generates detailed report
 */

const { PrismaClient } = require('@prisma/client');
const { createClient } = require('@supabase/supabase-js');
const dotenv = require('dotenv');
const path = require('path');

// Load .env from backend root
dotenv.config({ path: path.resolve(__dirname, '..', '.env') });

const prisma = new PrismaClient();

// Initialize Supabase admin client
const supabaseUrl = process.env.SUPABASE_URL;
const supabaseServiceRoleKey = process.env.SUPABASE_SERVICE_ROLE_KEY;

if (!supabaseUrl || !supabaseServiceRoleKey) {
  console.error('❌ SUPABASE_URL and SUPABASE_SERVICE_ROLE_KEY must be set in .env');
  process.exit(1);
}

const supabaseAdmin = createClient(supabaseUrl, supabaseServiceRoleKey, {
  auth: { autoRefreshToken: false, persistSession: false },
});

const args = process.argv.slice(2);
const isDryRun = args.includes('--dry-run');
const isExecute = args.includes('--execute');

if (!isDryRun && !isExecute) {
  console.log('');
  console.log('╔══════════════════════════════════════════════════════════╗');
  console.log('║        Existing Users Migration Script                  ║');
  console.log('╠══════════════════════════════════════════════════════════╣');
  console.log('║  Usage:                                                 ║');
  console.log('║    node scripts/migrate-existing-users.js --dry-run     ║');
  console.log('║    node scripts/migrate-existing-users.js --execute     ║');
  console.log('╚══════════════════════════════════════════════════════════╝');
  console.log('');
  process.exit(0);
}

const TEMP_PASSWORD = 'TempPass123!'; // Users should change this on first login

// Test accounts use the fixed test password so E2E tests can log in.
const TEST_ACCOUNTS = new Set([
  'owner.test@m3dl.com',
  'ahmed.samir@m3dl.com',
  'ali.salah@m3dl.com',
  'super@m3dl.com',
]);

function passwordForUser(email) {
  return TEST_ACCOUNTS.has(String(email).toLowerCase()) ? '123456' : TEMP_PASSWORD;
}

async function run() {
  console.log('');
  console.log(isDryRun ? '🔍 DRY RUN MODE — No changes will be made' : '⚡ EXECUTE MODE — Changes will be applied');
  console.log('');

  // Find all Prisma users without supabaseId
  const usersToMigrate = await prisma.user.findMany({
    where: { supabaseId: null },
    orderBy: { createdAt: 'asc' },
    select: { id: true, name: true, email: true, role: true, createdAt: true },
  });

  const total = usersToMigrate.length;
  console.log(`📊 Found ${total} users without supabaseId\n`);

  if (total === 0) {
    console.log('✅ All users already migrated. Nothing to do.');
    await prisma.$disconnect();
    return;
  }

  const report = {
    total,
    migrated: 0,
    skipped: 0,
    failed: [],
    resumePosition: null,
  };

  for (let i = 0; i < usersToMigrate.length; i++) {
    const user = usersToMigrate[i];
    const index = i + 1;

    process.stdout.write(`[${index}/${total}] Processing: ${user.email} (${user.role})... `);

    try {
      // Step 1: Check if Supabase user already exists with this email
      // (admin.getUserByEmail is not available in this supabase-js version;
      //  listUsers + filter is the supported approach)
      const { data: listData, error: listError } = await supabaseAdmin.auth.admin.listUsers({ page: 1, perPage: 1000 });
      if (listError) {
        console.log(`❌ Lookup failed: ${listError.message}`);
        report.failed.push({ email: user.email, reason: listError.message });
        continue;
      }

      const existingUser = (listData?.users || []).find(u => u.email && u.email.toLowerCase() === user.email.toLowerCase());

      if (existingUser) {
        // Supabase user exists — link IDs
        const supabaseId = existingUser.id;

        if (isDryRun) {
          console.log(`🔗 Would link to existing Supabase user: ${supabaseId}`);
          report.skipped++;
        } else {
          await prisma.user.update({
            where: { id: user.id },
            data: { supabaseId },
          });
          console.log(`✅ Linked to existing Supabase user: ${supabaseId}`);
          report.migrated++;
        }
      } else {
        // Supabase user doesn't exist — create one
        if (isDryRun) {
          console.log(`📝 Would create Supabase user (dry run)`);
          report.skipped++;
        } else {
          const { data: createdData, error: createError } = await supabaseAdmin.auth.admin.createUser({
            email: user.email,
            password: passwordForUser(user.email),
            email_confirm: true,
            user_metadata: {
              name: user.name,
              role: user.role,
              migrated: true,
            },
          });

          if (createError) {
            console.log(`❌ Create failed: ${createError.message}`);
            report.failed.push({ email: user.email, reason: createError.message });
            continue;
          }

          const supabaseId = createdData.user.id;

          await prisma.user.update({
            where: { id: user.id },
            data: { supabaseId },
          });

          console.log(`✅ Created Supabase user: ${supabaseId}`);
          report.migrated++;
        }
      }

      report.resumePosition = user.id;
    } catch (err) {
      console.log(`❌ Error: ${err.message}`);
      report.failed.push({ email: user.email, reason: err.message });
    }
  }

  // Print report
  console.log('');
  console.log('╔══════════════════════════════════════════════════════════╗');
  console.log('║                    MIGRATION REPORT                      ║');
  console.log('╠══════════════════════════════════════════════════════════╣');
  console.log(`║  Total users processed:  ${String(report.total).padEnd(30)}║`);
  console.log(`║  Successfully migrated: ${String(report.migrated).padEnd(30)}║`);
  console.log(`║  Skipped (dry run):     ${String(report.skipped).padEnd(30)}║`);
  console.log(`║  Failed:                ${String(report.failed.length).padEnd(30)}║`);
  console.log(`║  Resume position:       ${String(report.resumePosition || 'N/A').padEnd(30)}║`);
  console.log('╚══════════════════════════════════════════════════════════╝');
  console.log('');

  if (report.failed.length > 0) {
    console.log('❌ Failed users:');
    report.failed.forEach(f => console.log(`   - ${f.email}: ${f.reason}`));
    console.log('');
  }

  if (isDryRun) {
    console.log('🔍 Dry run complete. Run with --execute to apply changes.');
  } else {
    console.log('✅ Migration complete.');
  }

  await prisma.$disconnect();
}

run().catch(async (err) => {
  console.error('❌ Fatal error:', err);
  await prisma.$disconnect();
  process.exit(1);
});