// Dump the local marketing packages as SQL INSERTs for the production database.
const { PrismaClient } = require('@prisma/client');
const prisma = new PrismaClient();

const esc = (s) => (s === null || s === undefined ? 'NULL' : `'${String(s).replace(/'/g, "''")}'`);
const arr = (a) => `ARRAY[${a.map(esc).join(',')}]::text[]`;

(async () => {
  const rows = await prisma.subscriptionPackage.findMany({
    where: { id: { startsWith: 'pkg-marketing-' } },
    orderBy: { price: 'asc' },
  });
  console.error(`found ${rows.length} marketing packages locally`);
  const out = [];
  for (const r of rows) {
    const sql =
      `INSERT INTO "SubscriptionPackage" (id, name, "nameAr", months, price, "hasCoach", features, "maxTrainees", description, "isActive") ` +
      `VALUES (${esc(r.id)}, ${esc(r.name)}, ${esc(r.nameAr)}, ${r.months}, ${r.price}, ${r.hasCoach ? 'true' : 'false'}, ` +
      `${arr(r.features)}, ${r.maxTrainees === null ? 'NULL' : r.maxTrainees}, ${esc(r.description)}, true) ` +
      `ON CONFLICT (id) DO UPDATE SET name = EXCLUDED.name, "nameAr" = EXCLUDED."nameAr", months = EXCLUDED.months, ` +
      `price = EXCLUDED.price, "hasCoach" = EXCLUDED."hasCoach", features = EXCLUDED.features, "maxTrainees" = EXCLUDED."maxTrainees", ` +
      `description = EXCLUDED.description, "isActive" = true, "updatedAt" = now();`;
    out.push(sql + ';');
  }
  require('fs').writeFileSync(require('path').join(__dirname, 'pkg-marketing.utf8.sql'), out.join('\n') + '\n', 'utf8');
  console.error(`wrote pkg-marketing.utf8.sql (${out.length} statements)`);
  await prisma.$disconnect();
})().catch(async (e) => {
  console.error('failed:', e.message);
  await prisma.$disconnect();
  process.exit(1);
});
