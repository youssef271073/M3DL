// Quick DB + module check for m3dl-backend
const fs = require('fs');
const path = require('path');
const backend = 'd:/m3dll/m3dl-backend';
const env = fs.readFileSync(path.join(backend, '.env'), 'utf8');
const m = env.split('\n').map(l => l.trim()).filter(l => l.startsWith('DATABASE_URL='))[0];
const dbUrl = m ? m.slice('DATABASE_URL='.length).replace(/^['"]|['"]$/g, '') : null;
console.log('DATABASE_URL found:', !!dbUrl);

async function main() {
  const { PrismaClient } = require(path.join(backend, 'node_modules/@prisma/client'));
  const p = new PrismaClient({ datasources: dbUrl ? { db: { url: dbUrl } } : undefined });
  try {
    const r = await p.$queryRaw`SELECT 1 AS ok`;
    console.log('DB OK:', JSON.stringify(r));
  } catch (e) {
    console.error('DB FAIL:', e.message);
  } finally {
    await p.$disconnect();
  }
}
main();
