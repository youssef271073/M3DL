const prisma = require('../config/prisma');
const cacheService = require('../services/cache.service');
const poolMonitor = require('../services/pool-monitor.service');

/**
 * Enhanced health check (C3):
 * Runs real dependency probes and reports a composite status.
 *
 * Response shape (backward compatible — `data.time` is preserved):
 *   {
 *     success: true|false,
 *     message: 'healthy' | 'degraded',
 *     data: {
 *       time,
 *       checks: { database, redis, cache, pool, timestamp },
 *       uptime,
 *       memory,
 *     }
 *   }
 *
 * HTTP status: 200 when all critical checks pass, 503 when degraded.
 * The endpoint never throws — a failing dependency yields 'error', not a 500.
 *
 * FIX 3 / BONUS 4: `checks.pool` reports Prisma connection-pool gauges
 * (limit, in-flight, queued) so ops can tell when concurrency reaches the cap.
 */
exports.healthCheck = async (req, res) => {
  const checks = {
    database: 'pending',
    redis: process.env.CACHE_DRIVER === 'redis' ? 'pending' : 'n/a',
    cache: 'pending',
    sentry: 'pending',
    pool: 'pending',
    timestamp: new Date().toISOString(),
  };

  // DB probe — SELECT 1 with a short guard so the check itself never hangs.
  try {
    await Promise.race([
      prisma.$queryRaw`SELECT 1`,
      new Promise((_, reject) => setTimeout(() => reject(new Error('timeout')), 5000)),
    ]);
    checks.database = 'ok';
  } catch (e) {
    checks.database = 'error';
  }

  // FIX 3 / BONUS 4 — connection-pool gauges (limit + current in-flight load).
  const poolMetrics = poolMonitor.getPoolMetrics();
  if (poolMetrics.limit > 0) {
    checks.pool = {
      status: poolMetrics.waitingApprox > 0 ? 'degraded' : 'ok',
      ...poolMetrics,
    };
  } else {
    checks.pool = { status: 'error' };
  }

  // Cache probe — round-trip write + read through the active driver.
  try {
    await cacheService.set('health:check', 'ok', 10);
    const readBack = await cacheService.get('health:check');
    checks.cache = readBack === 'ok' ? 'ok' : 'error';
  } catch (e) {
    checks.cache = 'error';
  }

  // Redis status mirrors the effective driver picked up by the cache service.
  const redisHealthy = cacheService.driverName === 'redis' && checks.cache === 'ok';
  if (checks.redis === 'pending') checks.redis = redisHealthy ? 'ok' : 'error';

  // Error reporting status — 'ok' means the SDK is initialised with a DSN.
  try {
    const { SENTRY_ENABLED } = require('../config/sentry');
    checks.sentry = SENTRY_ENABLED ? 'ok' : 'off';
  } catch (e) {
    checks.sentry = 'off';
  }

  const allOk = checks.database === 'ok' && checks.cache === 'ok';
  const status = allOk ? 200 : 503;

  const mem = process.memoryUsage();
  const payload = {
    success: allOk,
    message: allOk ? 'healthy' : 'degraded',
    data: {
      time: new Date().toISOString(),
      checks,
      uptime: process.uptime(),
      memory: {
        rssMb: +(mem.rss / 1024 / 1024).toFixed(2),
        heapUsedMb: +(mem.heapUsed / 1024 / 1024).toFixed(2),
      },
    },
  };

  res.status(status).json(payload);
};
