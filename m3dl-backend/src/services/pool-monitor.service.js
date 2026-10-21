/**
 * M3DL Pool Monitor — manual Prisma connection-pool gauges (BONUS FIX 4).
 *
 * Prisma ≥6 does not expose connection-pool introspection through the stable
 * client API, so we track the pool manually:
 *
 *   - activeQueries  → connections currently busy executing a query
 *   - idleApprox     → poolLimit - activeQueries (approximation; the engine
 *                      additionally holds connections for future queries)
 *   - waitingApprox  → activeQueries - poolLimit (positive means requests are
 *                      queueing for a free slot — the exact condition that
 *                      pool_timeout lets fail with error P2024)
 *
 * Instrumentation uses the documented `query.$allModels.$allOperations` client
 * extension — every MODEL operation is counted. Raw `$queryRaw`/`$executeRaw`
 * calls (health checks, rare) are excluded because the query extension does not
 * intercept them; this keeps the wrapper 100% safe for business queries.
 *
 * This module imports nothing from the app (except the Prisma client passed to
 * `instrument()`) — no circular dependency risk.
 */

// Serverless runs scale horizontally, so every instance opens its own pool.
// A big pool per instance easily exceeds the managed Postgres connection
// limit (Supabase: 15 on the direct connection), which makes new connections
// fail and takes the whole API down. Keep the serverless pool small and let
// Vercel add instances instead - DATABASE_CONNECTION_LIMIT still overrides it.
const isServerless = Boolean(process.env.VERCEL || process.env.AWS_LAMBDA_FUNCTION_NAME);
const DEFAULT_POOL_LIMIT = isServerless ? 8 : 50;
const DEFAULT_POOL_TIMEOUT = 10;

const POOL_LIMIT = Number(process.env.DATABASE_CONNECTION_LIMIT) || DEFAULT_POOL_LIMIT;
const POOL_TIMEOUT = Number(process.env.DATABASE_POOL_TIMEOUT) || DEFAULT_POOL_TIMEOUT;

const poolGauge = {
  limit: POOL_LIMIT,
  timeoutSeconds: POOL_TIMEOUT,
  totalQueries: 0,
  activeQueries: 0,
  maxActiveQueries: 0,
  waitingPeak: 0,
  queryErrors: 0,
  lastQueryMs: 0,
  startedAt: Date.now(),
};

/**
 * Wrap EVERY model query with an in-flight counter.
 * Returns the extended client — callers must export it so the whole app
 * runs on the instrumented singleton.
 */
function instrument(prismaClient) {
  const tracked = prismaClient.$extends({
    query: {
      $allModels: {
        $allOperations({ args, query }) {
          poolGauge.totalQueries += 1;
          poolGauge.activeQueries += 1;

          if (poolGauge.activeQueries > poolGauge.maxActiveQueries) {
            poolGauge.maxActiveQueries = poolGauge.activeQueries;
          }
          const waiting = poolGauge.activeQueries - poolGauge.limit;
          if (waiting > poolGauge.waitingPeak) {
            poolGauge.waitingPeak = waiting;
          }

          const startedAt = process.hrtime.bigint();
          return query(args)
            .catch((err) => {
              poolGauge.queryErrors += 1;
              throw err;
            })
            .finally(() => {
              poolGauge.activeQueries -= 1;
              poolGauge.lastQueryMs = Math.round(Number(process.hrtime.bigint() - startedAt) / 1e4) / 100;
            });
        },
      },
    },
  });

  return tracked;
}

/** Snapshot of the pool gauges for /api/metrics and /api/health. */
function getPoolMetrics() {
  const activeQueries = Math.max(0, poolGauge.activeQueries);
  return {
    limit: poolGauge.limit,
    timeoutSeconds: poolGauge.timeoutSeconds,
    activeQueries,
    idleApprox: Math.max(0, poolGauge.limit - activeQueries),
    waitingApprox: Math.max(0, activeQueries - poolGauge.limit),
    waitingPeak: poolGauge.waitingPeak,
    totalQueries: poolGauge.totalQueries,
    maxActiveQueries: poolGauge.maxActiveQueries,
    queryErrors: poolGauge.queryErrors,
    lastQueryMs: poolGauge.lastQueryMs,
    uptimeSeconds: Math.round((Date.now() - poolGauge.startedAt) / 1000),
  };
}

module.exports = {
  instrument,
  getPoolMetrics,
  POOL_LIMIT,
  POOL_TIMEOUT,
};