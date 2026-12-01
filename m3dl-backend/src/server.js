const http = require('http');
const express = require('express');
const cors = require('cors');
const helmet = require('helmet');
const path = require('path');
const dotenv = require('dotenv');

// Load environment variables immediately
dotenv.config();

const routes = require('./routes');
const errorHandler = require('./middlewares/errorHandler');
const requestContext = require('./middlewares/requestContext');
const requestMonitor = require('./middlewares/requestMonitor'); // LOW-3: wire up previously unused middleware
const { apiLimiter, authLimiter, registerLimiter, telegramWebhookLimiter } = require('./middlewares/rateLimiter');
const { initSocket } = require('./socket');
const logger = require('./utils/logger');

// Sentry is optional — loaded/initialized only when a DSN is configured.
// The DSN comes from the deployment env (SENTRY_DSN) or from the default
// below, which points at our GlitchTip project (a Sentry-compatible service).
// A DSN is a public project identifier — not a secret.
const { SENTRY_DSN } = require('./config/sentry');
const Sentry = SENTRY_DSN ? require('@sentry/node') : null;

const app = express();
const httpServer = http.createServer(app);
const PORT = process.env.PORT || 5000;

// Behind Vercel's edge proxy (serverless) Express must trust the first hop so
// express-rate-limit can read the real client IP from X-Forwarded-For instead
// of erroring with ERR_ERL_UNEXPECTED_X_FORWARDED_FOR on every request.
if (process.env.VERCEL) app.set('trust proxy', 1);

// Sentry error tracking + performance tracing.
// Initialized only when SENTRY_DSN is configured (optional; safe no-op otherwise).
// NOTE: @sentry/node ≥8 uses `*Integration()` factory functions instead of the
// legacy `new Sentry.Integrations.*` API, and replaces Sentry.Handlers.errorHandler
// with setupExpressErrorHandler(app). Everything is guarded so a misconfiguration
// can never prevent the server from booting.
if (Sentry) {
  try {
    const integrations = [
      Sentry.httpIntegration({ tracing: true }),
      Sentry.expressIntegration({ app }),
    ];
    if (process.env.NODE_ENV === 'production') {
      // Prisma instrumentation (query spans). The client is required lazily and
      // cached by Node, so this does not open a second connection.
      const prismaClient = require('./config/prisma');
      integrations.push(Sentry.prismaIntegration({ client: prismaClient }));
    }
    if (process.env.SENTRY_PROFILING === 'true') {
      // Continuous profiling via @sentry/profiling-node. Only enabled explicitly:
      // the native CPU profiler is published for LTS Node ABI versions, so this
      // must not be force-enabled on a non-LTS runtime.
      try {
        const { nodeProfilingIntegration } = require('@sentry/profiling-node');
        integrations.push(nodeProfilingIntegration());
      } catch (profErr) {
        logger.warn(`Sentry profiling unavailable — ${profErr.message}`);
      }
    }

    Sentry.init({
      dsn: SENTRY_DSN,
      environment: process.env.NODE_ENV || 'development',
      release: process.env.SENTRY_RELEASE || `m3dl-backend@${require('../package.json').version}`,
      tracesSampleRate: process.env.NODE_ENV === 'production' ? 0.2 : 1.0,
      profilesSampleRate: process.env.SENTRY_PROFILING === 'true' ? 1.0 : undefined,
      integrations,
    });
    logger.info('🪝 Sentry initialized');
  } catch (sentryErr) {
    logger.error(`Sentry init failed (continuing without it): ${sentryErr.message}`);
  }
}

// Validate required environment variables on startup
const REQUIRED_ENV_VARS = ['DATABASE_URL', 'SUPABASE_URL', 'SUPABASE_SERVICE_ROLE_KEY'];
const missing = REQUIRED_ENV_VARS.filter(v => !process.env[v]);
if (missing.length) {
  console.error('');
  console.error('╔══════════════════════════════════════════════════════════╗');
  console.error('║            ❌ MISSING REQUIRED ENVIRONMENT VARIABLES       ║');
  console.error('╠══════════════════════════════════════════════════════════╣');
  missing.forEach(v => {
    console.error(`║   🔴 ${v.padEnd(48)}║`);
  });
  console.error('╠══════════════════════════════════════════════════════════╣');
  console.error('║  The application will exit. Set missing vars in .env   ║');
  console.error('║  or in your deployment environment before restarting.   ║');
  if (missing.includes('SUPABASE_URL')) {
    console.error('║                                                          ║');
    console.error('║  💡 Set SUPABASE_URL from your Supabase project settings ║');
  }
  if (missing.includes('SUPABASE_SERVICE_ROLE_KEY')) {
    console.error('║                                                          ║');
    console.error('║  💡 Set SUPABASE_SERVICE_ROLE_KEY from Supabase settings ║');
  }
  console.error('╚══════════════════════════════════════════════════════════╝');
  console.error('');
  process.exit(1);
}

// Security middleware
const { isAllowedOrigin } = require('./config/cors-origins');
app.use(helmet());

const corsOrigin = process.env.NODE_ENV === 'production'
  ? (origin, callback) => callback(null, isAllowedOrigin(origin))
  : true;

app.use(cors({
  origin: corsOrigin,
  credentials: true,
}));
app.use(express.json({ limit: '10mb' }));
app.use(express.urlencoded({ extended: true, limit: '10mb' }));

// Attach requestId + structured lifecycle logging
app.use(requestContext);

// LOW-3: Request performance monitor (logs slow requests >500ms)
app.use(requestMonitor);

// Webhook rate limiting
app.use('/api/webhooks/telegram', telegramWebhookLimiter);

// Rate limiting - auth endpoints stricter
app.use('/api/auth/register', registerLimiter);
// In test mode the auth login/forgot-password limits are disabled so the
// security suite can exercise the real auth flows without tripping the
// (intentionally tight) per-IP limiter. The API limiter and register limiter
// remain active in all environments.
if (process.env.NODE_ENV !== 'test') {
  app.use('/api/auth/login', authLimiter);
  // /api/auth/forgot-password has its OWN budget (codeSendLimiter: per IP and
  // per e-mail) - it must not share the login budget, otherwise a gym whose
  // members all forget their password at once locks everybody out.
}

// General API rate limiting
app.use('/api/', apiLimiter);

// ---------------------------------------------------------------------------
// Serverless background-jobs tick.
//
// Vercel has no long-lived process, so the setInterval() jobs that
// startNotificationScheduler() wires up (scheduled notifications every minute,
// abandoned-workout auto-skip, subscription expiry, freeze expiry) NEVER run
// in production. Cron jobs can't fix this either: Hobby plans reject any
// schedule more frequent than once per day.
//
// So run them opportunistically on real traffic instead: at most once per
// minute per instance, fire-and-forget (setImmediate) so no response is ever
// delayed. Every job acquires a DB-level lock with a 2h stale-TTL, so
// concurrent instances and mid-run freezes are safe — a killed invocation
// self-heals on the next tick.
// ---------------------------------------------------------------------------
if (process.env.VERCEL) {
  let lastSchedulerTick = 0;
  app.use((req, res, next) => {
    const now = Date.now();
    if (now - lastSchedulerTick >= 60 * 1000) {
      lastSchedulerTick = now;
      setImmediate(async () => {
        try {
          const scheduler = require('./services/scheduler.service');
          await scheduler.processNotificationSchedules();
          await scheduler.processAbandonedWorkouts();
          await scheduler.processExpiredSubscriptions();
          await scheduler.processExpiredFreezes();
        } catch (err) {
          logger.warn('[Scheduler] serverless tick failed:', err.message);
        }
      });
    }
    next();
  });
}

// ---------------------------------------------------------------------------
// Command Center master switches (written by m3dl-control into AppSettings).
//   system.killswitch  = 'on' -> every /api request refused (full platform pause)
//   system.maintenance = 'on' -> /api refused EXCEPT /api/auth/* (admins can
//                          still sign in); static www keeps serving by design
// In-memory cache30s: toggles apply within30 seconds without a DB read per
// request. On DB errors the LAST KNOWN state stands (never fails open to a
// broken read). Local opt-in: ENABLE_CONTROL_SWITCHES=1
// ---------------------------------------------------------------------------
if (process.env.VERCEL || process.env.ENABLE_CONTROL_SWITCHES === '1') {
  let switches = { at: 0, maintenance: 'off', killswitch: 'off', message: '' };
  const loadSwitches = async () => {
    try {
      const prisma = require('./config/prisma');
      const rows = await prisma.appSettings.findMany({
        where: { key: { in: ['system.maintenance', 'system.maintenance.message', 'system.killswitch'] } },
        select: { key: true, value: true },
      });
      const map = {};
      rows.forEach((r) => { map[r.key] = r.value; });
      switches = {
        at: Date.now(),
        maintenance: map['system.maintenance'] || 'off',
        killswitch: map['system.killswitch'] || 'off',
        message: map['system.maintenance.message'] || '',
      };
    } catch (e) {
      switches.at = Date.now(); // keep last known state, retry next window
      logger.warn('[switches] read failed:', e.message);
    }
  };
  app.use(async (req, res, next) => {
    try {
      if (Date.now() - switches.at > 30000) await loadSwitches();
      const path = (req.path || req.url || '').split('?')[0];
      if (switches.killswitch === 'on') {
        return res.status(503).json({ success: false, code: 'SERVICE_DISABLED', message: 'The platform is temporarily paused by the operator.' });
      }
      if (switches.maintenance === 'on' && path.indexOf('/api/auth/') !== 0) {
        return res.status(503).json({ success: false, code: 'MAINTENANCE', message: switches.message || 'Scheduled maintenance in progress - please try again shortly.' });
      }
    } catch (e) {
      // never block the request because of the switch check itself
    }
    next();
  });
}

// API routes
app.use('/api', routes);

// Performance/observability metrics endpoint (Task C2) — super_owner or allow-listed IP
const metricsRouter = require('./routes/metrics');
app.use('/api', metricsRouter);

// Serve static uploads
// Phase 2 — static asset cache headers:
//   - HTML          : never cached
//   - Images        : public, max-age=86400
//   - Versioned refs: public, max-age=31536000, immutable (hash in filename or ?v=)
const IMAGE_EXTENSIONS = new Set([
  '.jpg', '.jpeg', '.png', '.gif', '.webp', '.svg', '.avif', '.jfif', '.ico', '.bmp',
]);
// Matches a content hash in the filename segment (8-32 hex chars), e.g.
//   logo-a1b2c3d4e5f60718.png   or   name.abc12345.js
const HASHED_FILENAME_RE = /[._-][a-f0-9]{8,32}(?:\.[a-z0-9]{2,5})?$/i;

const uploadsDir = path.join(__dirname, '../uploads');
app.use('/uploads', (req, res, next) => {
  const urlPath = req.path || '';
  const ext = path.extname(urlPath).toLowerCase();

  // Do not cache HTML files
  if (ext === '.html' || ext === '.htm' || ext === '') {
    res.setHeader('Cache-Control', 'no-store');
    return next();
  }

  const isVersioned = (req.query && req.query.v !== undefined)
    || HASHED_FILENAME_RE.test(urlPath);

  res.setHeader(
    'Cache-Control',
    isVersioned
      ? 'public, max-age=31536000, immutable'
      : IMAGE_EXTENSIONS.has(ext)
        ? 'public, max-age=86400'
        : 'public, max-age=3600',
  );
  next();
}, express.static(uploadsDir));

// Root
app.get('/', (req, res) => {
  res.json({
    message: 'معضل Backend Running',
    status: 'ok',
    version: '2.0.0',
  });
});

// 404
app.use((req, res) => {
  res.status(404).json({
    success: false,
    message: 'Route not found',
    path: req.originalUrl,
  });
});

// Sentry error capture (when enabled) — placed before our own handler so
// Sentry can forward the error, then our handler still formats the response.
if (Sentry && SENTRY_DSN) {
  Sentry.setupExpressErrorHandler(app);
}

// Global error handler
app.use(errorHandler);

const prisma = require('./config/prisma');

const startNotificationScheduler = async () => {
  logger.info('⏰ Starting background scheduler service...');
  const schedulerService = require('./services/scheduler.service');

  // Fix (crash safety): recover any stale DB-level locks left by a previously
  // crashed instance — without this the expired-subscription job could never
  // run again. Safe across multiple instances (idempotent row updates).
  try {
    const cleared = await schedulerService.recoverStaleLocks();
    logger.info(`🔓 Stale lock recovery finished (${cleared} cleared)`);
  } catch (err) {
    logger.error('🔐 Stale lock recovery failed:', err.message);
  }

  // Notification scheduler: every 1 minute
  // Uses DB-level locking so only one instance processes
  setInterval(async () => {
    await schedulerService.processNotificationSchedules();
  }, 60000);

  // Abandoned workout auto-skip: every 30 minutes
  // Uses DB-level locking so only one instance processes
  setInterval(async () => {
    await schedulerService.processAbandonedWorkouts();
  }, 30 * 60 * 1000);

  // Subscription expiry check: every 1 hour
  // Uses DB-level locking so only one instance processes expired subscriptions.
  setInterval(async () => {
    await schedulerService.processExpiredSubscriptions();
  }, 60 * 60 * 1000);

  // Sprint 18 — Freeze natural-expiry check: every 1 hour
  // Uses DB-level locking so only one instance processes expired freezes.
  setInterval(async () => {
    await schedulerService.processExpiredFreezes();
  }, 60 * 60 * 1000);

  // Run a startup check after 5 seconds to process any pending expiries immediately
  setTimeout(async () => {
    logger.info('⏰ Running initial startup checks...');
    await schedulerService.processExpiredSubscriptions();
    await schedulerService.processExpiredFreezes();
  }, 5000);
};

initSocket(httpServer, app);

// Vercel serverless mode (process.env.VERCEL is set by the platform): export
// the Express app only — no listen(), no socket server, no background
// schedulers (they must not run inside request-scoped invocations).
const IS_SERVERLESS = !!process.env.VERCEL;

if (IS_SERVERLESS) {
  logger.info('⚡ Vercel serverless mode — app exported without listen/socket/schedulers');

  // Engine.IO builds its WebSocket layer on the server's 'listening' event,
  // which never fires on Vercel (the platform calls our handler directly).
  // Polling works without it; emitting manually keeps the ws engine ready.
  httpServer.emit('listening');

  // Export a handler that replays every request onto the shared httpServer.
  // initSocket() attached Socket.IO to httpServer, and engine.io WRAPS the
  // Express request listener — exporting the bare Express app bypassed that
  // wrapper, so /socket.io/* never reached Socket.IO (404 on production) and
  // realtime silently degraded to polling everywhere (the in-app delay).
  // The wrapper delegates every non-/socket.io path to the cached Express
  // listeners, so /api behavior is unchanged.
  module.exports = (req, res) => { httpServer.emit('request', req, res); };
} else {
  httpServer.listen(PORT, () => {
    logger.info(`🚀 Server running on http://localhost:${PORT}`);
    logger.info(`📍 API: http://localhost:${PORT}/api`);
    logger.info(`🔌 Socket.IO: ws://localhost:${PORT}/socket.io`);
    logger.info(`🔧 Environment: ${process.env.NODE_ENV || 'development'}`);
    startNotificationScheduler();
  });
  module.exports = app;
}