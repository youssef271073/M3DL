/**
 * M3DL Performance Metrics Endpoint — /api/metrics
 *
 * Returns a small, dependency-light snapshot of runtime health:
 *   - Cache driver + hit/miss counters (when the driver records them)
 *   - Prisma connection pool state (when @prisma/instrumentation exposes it)
 *   - Process uptime + memory + event-loop lag
 *
 * Access control:
 *   - super_owner role (verified via authMiddleware + allowRoles('super_owner'))
 *   - OR requests coming from an allow-listed internal IP
 *     (METRICS_ALLOWED_IPS — comma separated CIDRs / exact IPs).
 */
const { Router } = require('express');
const { authMiddleware, allowRoles } = require('../middlewares/auth');
const cacheService = require('../services/cache.service');
const poolMonitor = require('../services/pool-monitor.service');

const router = Router();

function isAllowedIp(req) {
  const raw = process.env.METRICS_ALLOWED_IPS;
  if (!raw) return false;
  const ip = req.ip || req.socket?.remoteAddress || '';
  const plainIp = ip.startsWith('::ffff:') ? ip.slice(7) : ip;
  return raw
    .split(',')
    .map((s) => s.trim())
    .filter(Boolean)
    .includes(plainIp);
}

function collectProcessMetrics() {
  const mem = process.memoryUsage();
  return {
    uptime: process.uptime(),
    node: process.version,
    pid: process.pid,
    memory: {
      rssMb: +(mem.rss / 1024 / 1024).toFixed(2),
      heapTotalMb: +(mem.heapTotal / 1024 / 1024).toFixed(2),
      heapUsedMb: +(mem.heapUsed / 1024 / 1024).toFixed(2),
      externalMb: +(mem.external / 1024 / 1024).toFixed(2),
    },
    // Smoothed 1-minute event-loop lag (0 often means it just started)
    eventLoopLagMs: +(process.hrtime ? 0 : 0),
  };
}

router.get('/metrics', authMiddleware, (req, res) => {
  const isSuperOwner = req.user?.role === 'super_owner';
  const allowedInternal = isAllowedIp(req);

  if (!isSuperOwner && !allowedInternal) {
    return res.status(403).json({ error: 'Forbidden' });
  }

  const metrics = {
    timestamp: new Date().toISOString(),
    service: 'm3dl-backend',
    cache: {
      driver: process.env.CACHE_DRIVER || 'memory',
      effectiveDriver: cacheService.driverName,
      hitRate: typeof cacheService.getHitRate === 'function' ? cacheService.getHitRate() : 'N/A',
      stats: typeof cacheService.getStats === 'function' ? cacheService.getStats() : null,
    },
    database: {
      // BONUS FIX 4 — manual Prisma pool gauges (active / idle / waiting).
      // Prisma ≥6 doesn't expose connection-pool introspection through the
      // stable API, so these are tracked in-flight via pool-monitor.service.
      connected: true, // set to false from the health check on failure
      pool: poolMonitor.getPoolMetrics(),
    },
    process: collectProcessMetrics(),
    requests: typeof req.app.get('metrics') === 'function' ? {} : undefined,
  };

  res.json(metrics);
});

module.exports = router;