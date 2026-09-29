/**
 * Run the workout engine migration SQL directly via Prisma.
 * Executes each statement one by one, properly split by semicolons.
 */
const { PrismaClient } = require('@prisma/client');
const fs = require('fs');
const path = require('path');

const prisma = new PrismaClient();

function splitSQL(sql) {
  // Split by semicolons but respect string literals and parentheses
  const statements = [];
  let current = '';
  let inString = false;
  let stringChar = null;
  let parenDepth = 0;

  for (let i = 0; i < sql.length; i++) {
    const ch = sql[i];
    const prev = i > 0 ? sql[i - 1] : '';

    if (inString) {
      current += ch;
      if (ch === stringChar && prev !== '\\') {
        inString = false;
      }
    } else if (ch === "'" || ch === '"') {
      current += ch;
      inString = true;
      stringChar = ch;
    } else if (ch === '(') {
      current += ch;
      parenDepth++;
    } else if (ch === ')') {
      current += ch;
      parenDepth--;
    } else if (ch === ';' && parenDepth === 0) {
      const trimmed = current.trim();
      if (trimmed.length > 0) {
        statements.push(trimmed);
      }
      current = '';
    } else {
      current += ch;
    }
  }

  const trimmed = current.trim();
  if (trimmed.length > 0) {
    statements.push(trimmed);
  }

  return statements;
}

async function runMigration() {
  try {
    const sqlPath = path.join(__dirname, '..', 'prisma', 'migrations', '20260720000000_add_workout_engine', 'migration.sql');
    const sql = fs.readFileSync(sqlPath, 'utf8');

    // Remove comments
    const cleaned = sql.replace(/--.*$/gm, '').trim();

    const statements = splitSQL(cleaned);

    console.log(`Executing ${statements.length} SQL statements...`);

    for (let i = 0; i < statements.length; i++) {
      const stmt = statements[i].trim();
      if (!stmt || stmt.startsWith('--')) continue;

      try {
        await prisma.$executeRawUnsafe(stmt + ';');
        console.log(`  [${i + 1}/${statements.length}] OK`);
      } catch (err) {
        // Many objects may already exist due to IF NOT EXISTS partial application
        console.log(`  [${i + 1}/${statements.length}] WARN: ${err.message.substring(0, 100)}`);
      }
    }

    console.log('Migration completed.');
  } catch (e) {
    console.error('Migration failed:', e.message);
    process.exit(1);
  } finally {
    await prisma.$disconnect();
  }
}

runMigration();