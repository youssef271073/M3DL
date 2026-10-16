const { PrismaClient } = require('@prisma/client');
const p = new PrismaClient({
  datasourceUrl: process.env.DATABASE_URL || 'postgresql://postgres:123456@localhost:5432/m3dl?schema=public'
});
(async () => {
  try {
    const areas = await p.$queryRawUnsafe('SELECT COUNT(*) AS n FROM "StoreDeliveryArea"');
    const cols = await p.$queryRawUnsafe("SELECT column_name FROM information_schema.columns WHERE table_name='StoreOrder' AND column_name IN ('deliveryFee','deliveryAreaName','couponDiscountAmount','couponDiscountPercent') ORDER BY column_name");
    console.log('delivery areas seeded:', areas[0].n);
    console.log('StoreOrder new columns:', cols.map((c) => c.column_name).join(', '));
    const tabs = await p.$queryRawUnsafe("SELECT tablename FROM pg_tables WHERE schemaname='public' AND tablename IN ('StoreDeliveryArea','StoreDiscountCode','StoreCouponUsage')");
    console.log('new tables:', tabs.map((t) => t.tablename).join(', '));
    const mig = await p.$queryRawUnsafe("SELECT migration_name, finished_at, rolled_back_at FROM _prisma_migrations WHERE migration_name='20261003000000_add_store_delivery_discount' ORDER BY started_at");
    console.log('migration records:', mig.length);
    mig.forEach((m) => console.log('  finished_at=', m.finished_at, ' rolled_back_at=', m.rolled_back_at));
  } catch (e) {
    console.error('ERR', e.message);
  } finally {
    await p.$disconnect();
  }
})();