/**
 * Prisma client singleton — connection-pool tuned for high concurrency (FIX 3).
 *
 * Problem:
 *   Prisma defaults a PostgreSQL pool to (num_physical_cpus * 2 + 1) ≈ 13
 *   connections, so a 1,000–2,000 concurrent-user load queues up and requests
 *   start failing fast (error P2024 “Timed out fetching a new connection”).
 *
 * Fix:
 *   - pool limit raised to 30 (env: DATABASE_CONNECTION_LIMIT)
 *   - pool timeout set to 10s (env: DATABASE_POOL_TIMEOUT)
 *
 * Prisma reads both settings from the datasource URL, so we rewrite the URL
 * before constructing the client. Only the runtime client is affected; the
 * schema/prisma CLI keep using the raw DATABASE_URL.
 */
const { PrismaClient } = require('@prisma/client');
const poolMonitor = require('../services/pool-monitor.service');

const POOL_LIMIT = poolMonitor.POOL_LIMIT;
const POOL_TIMEOUT = poolMonitor.POOL_TIMEOUT;

/** Append connection_limit + pool_timeout to the Prisma datasource URL (safe, idempotent). */
function buildDatabaseUrl(raw) {
  if (!raw) return raw;
  try {
    const url = new URL(raw);
    if (!url.searchParams.has('connection_limit')) {
      url.searchParams.set('connection_limit', String(POOL_LIMIT));
    }
    if (!url.searchParams.has('pool_timeout')) {
      url.searchParams.set('pool_timeout', String(POOL_TIMEOUT));
    }
    return url.toString();
  } catch (err) {
    console.warn(`[prisma] Could not parse DATABASE_URL for pool tuning - using it as-is. ${err.message}`);
    return raw;
  }
}

const prisma = new PrismaClient({
  log: process.env.NODE_ENV === 'development'
    ? ['query', 'info', 'warn', 'error']
    : ['error'],
  // Modern Prisma ≥6.7 option — overrides env("DATABASE_URL") without the
  // deprecated `datasources` block.
  datasourceUrl: buildDatabaseUrl(process.env.DATABASE_URL),
});

// Instrument the singleton with manual pool gauges (BONUS FIX 4).
const trackedPrisma = poolMonitor.instrument(prisma);

trackedPrisma.$connect()
  .then(() => console.log('[prisma] Database connected'))
  .catch(async (err) => {
    // A failed connect at boot must NEVER kill the process. In a serverless
    // runtime that turns one transient hiccup (or a momentarily exhausted
    // connection pool) into a full outage: the function restarts, fails again
    // and every request 500s. Instead we retry with a backoff and, if the
    // database is still unreachable, keep running - Prisma reconnects lazily
    // on the next query.
    console.error('[prisma] Initial database connection failed:', err.message);
    for (let attempt = 1; attempt <= 3; attempt += 1) {
      await new Promise((resolve) => setTimeout(resolve, attempt * 2000));
      try {
        await trackedPrisma.$connect();
        console.log(`[prisma] Database connected after retry ${attempt}`);
        return;
      } catch (retryErr) {
        console.error(`[prisma] Database reconnect attempt ${attempt} failed:`, retryErr.message);
      }
    }
    console.error('[prisma] Database still unreachable - keeping the process alive; Prisma will retry on the next request.');
  });

process.on('SIGINT', async () => {
  await trackedPrisma.$disconnect();
  process.exit(0);
});

module.exports = trackedPrisma;