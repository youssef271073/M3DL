/**
 * M3DL Phase 2 — Centralized CacheService.
 *
 * Drivers:
 *   - memory (default / development): in-process Map with TTL + periodic sweep
 *     + hard entry cap (bounded memory).
 *   - redis  (production): @upstash/redis REST client (lazy-loaded). Prefix
 *     deletion uses SCAN — never blocking KEYS.
 *
 * Rules:
 *   - Every key MUST be namespaced: m3dl:{area}:{id}:{resource}
 *   - Cache keys are derived from an AUTHORIZED request context only; scope /
 *     authorization decisions themselves are never cached.
 *   - Development logs cache hits/misses (console.log)
 *   - Any Redis failure degrades to a cache miss (null) — callers fall back to
 *     PostgreSQL. This service NEVER crashes a request.
 *   - Invalidation is only ever called AFTER a successful DB commit.
 *   - CACHE_ENABLED=false: reads bypass the cache (source of truth is
 *     PostgreSQL), writes and invalidation become safe no-ops, and API
 *     behavior is unchanged.
 *
 * Interface: get / set / delete / deleteByPrefix / getOrSet (single-flight)
 */
const prisma = require('../config/prisma');

const PREFIX = 'm3dl';
const DEFAULT_TTL_SECONDS = 300;          // fallback when no TTL supplied
// Dashboard TTL raised 60 -> 300 by the "after fixes" campaign (target-1000):
// each rebuild costs ~15 queries; 5x longer TTL (+ the per-write jitter below)
// cuts the stampede that saturated the Prisma pool at 1,000 VUs. Staleness is
// bounded to 5 minutes for owner/coach dashboards.
const DASHBOARD_TTL = 300;                // owner/coach dashboard lifetime
const CONVERSATION_PARTICIPANTS_TTL = 60; // socket typing participant cache

// ---------------------------------------------------------------------------
// Phase 3 — read-path cache TTLs (bounded per the Phase 3 spec)
// ---------------------------------------------------------------------------
const DASHBOARD_V2_TTL = 300;          // owner / super-owner dashboard V2 (120–300s)
const FINANCIAL_TTL = 300;             // financial aggregates (120–300s)
const PROGRESS_TTL = 60;               // trainee progress payload (30–60s)
const TODAY_WORKOUT_TTL = 60;          // today's workout snapshot (30–60s)
const CURRENT_PLAN_TTL = 60;           // current plan snapshot (30–60s)
const SUBSCRIPTION_GATE_TTL = 15;      // HARD cap — gate must never exceed 15s
const EXERCISES_TTL = 6 * 60 * 60;     // public exercise catalog (6h)
const MUSCLES_TTL = 6 * 60 * 60;       // public muscle library (6h)
const TIPS_TTL = 6 * 60 * 60;          // public tips catalog (6h)
const LEGAL_TTL = 24 * 60 * 60;        // legal content (24h)

// ---------------------------------------------------------------------------
// Phase 4 — read-path cache TTLs (bounded per the Phase 4 spec)
// ---------------------------------------------------------------------------
const GYM_CATALOG_TTL = 600;           // public active-gym catalog + by-code lookup (10m)
const PUBLIC_COACH_LIST_TTL = 300;     // public coach list per gym / volunteer coaches (5m)
const PACKAGES_TTL = 300;              // subscription packages catalog (5m)
const EXERCISE_GUIDES_TTL = 6 * 60 * 60; // CMS exercise-guide catalog (6h, like tips)
const WATER_STATUS_TTL = 60;           // daily water tracker summary (30–60s)
const WORKOUT_STATS_TTL = 60;          // trainee workout-stats summary (30–60s)
const STREAK_TTL = 120;                // personal streak (60–120s)
const SUPER_DASHBOARD_KPIS_TTL = 120;  // super-owner gym dashboard KPI cards
const ACHIEVEMENTS_TTL = 60;           // per-user achievements snapshot (30–60s)
const APPLICATION_STATS_TTL = 300;     // owner-application counts (5m)
const YEARLY_STREAK_TTL = 300;         // per-user yearly streak leaderboard (5m)
// Sprint 18 — Freeze + Announcement read-path TTLs (bounded per Phase 3 rules)
const FREEZE_SUMMARY_TTL = 60;        // trainee freeze summary (≤60s)
const FREEZE_LIST_TTL = 60;           // owner / super-owner freeze lists (≤60s)
const ANNOUNCEMENT_INBOX_TTL = 120;   // announcement inbox (≤120s)
const ANNOUNCEMENT_UNREAD_TTL = 30;   // announcement unread badge (≤30s)
const ANNOUNCEMENT_MANAGE_TTL = 120;  // announcement management lists (≤120s)

// ---------------------------------------------------------------------------
// Drivers
// ---------------------------------------------------------------------------

class MemoryDriver {
  constructor(maxEntries = 5000) {
    this.store = new Map();
    this.maxEntries = maxEntries;
    // Periodic cleanup to prevent unbounded memory growth (MED-5 equivalent)
    setInterval(() => this.sweep(), 60 * 1000).unref();
  }

  sweep() {
    const now = Date.now();
    for (const [key, item] of this.store.entries()) {
      if (now > item.expiry) this.store.delete(key);
    }
  }

  async get(key) {
    const item = this.store.get(key);
    if (!item) return null;
    if (Date.now() > item.expiry) {
      this.store.delete(key);
      return null;
    }
    return item.value;
  }

  async set(key, value, ttlSeconds) {
    // Hard bound: Map keeps insertion order, so dropping the first key evicts
    // the oldest entry when the in-process store reaches its cap. This keeps
    // memory bounded even when a large number of scope keys (e.g. many gym
    // leaderboards) are written faster than the 60s expiry sweep can run.
    if (this.store.size >= this.maxEntries && !this.store.has(key)) {
      this.store.delete(this.store.keys().next().value);
    }
    this.store.set(key, {
      value,
      expiry: Date.now() + (ttlSeconds * 1000),
    });
  }

  async delete(key) {
    this.store.delete(key);
  }

  async deleteByPrefix(prefix) {
    const safePrefix = String(prefix || '').trim();
    if (!safePrefix) return; // empty prefix is a safe no-op — never nuke the store
    for (const key of this.store.keys()) {
      if (key.startsWith(safePrefix)) this.store.delete(key);
    }
  }
}

class RedisDriver {
  constructor() {
    this.available = false;
    this.client = null;
    this.error = null;
    try {
      // @upstash/redis is lazy-loaded so the service works even when the
      // package is missing (in-memory fallback keeps the app alive).
      const { Redis } = require('@upstash/redis');
      const url = process.env.UPSTASH_REDIS_REST_URL;
      const token = process.env.UPSTASH_REDIS_REST_TOKEN;
      if (!url) {
        this.error = new Error('UPSTASH_REDIS_REST_URL is not set');
        return;
      }
      this.client = new Redis({ url, token });
      this.available = true;
    } catch (err) {
      this.error = err;
    }
  }

  async get(key) {
    if (!this.available) return null;
    return this.client.get(key); // string | null
  }

  async set(key, value, ttlSeconds) {
    if (!this.available) return;
    // value is an already-JSON-serialized string
    await this.client.set(key, value, { ex: ttlSeconds });
  }

  async delete(key) {
    if (!this.available) return;
    await this.client.del(key);
  }

  async deleteByPrefix(prefix) {
    if (!this.available) return;
    // SCAN-based prefix deletion — never blocking KEYS for application cache
    // invalidation. The MATCH pattern is only a hint; every candidate is
    // re-checked with startsWith() against the exact prefix, so an unrelated
    // namespace can never be deleted accidentally.
    const safePrefix = String(prefix || '').trim();
    if (!safePrefix) return; // empty prefix is a safe no-op
    const matchPattern = `${escapeRedisGlob(safePrefix)}*`;

    let cursor = '0';
    let guard = 0;
    do {
      const [nextCursor, matches] = await this.client.scan(cursor, { match: matchPattern, count: 100 });
      cursor = String(nextCursor == null ? '0' : nextCursor);
      const toDelete = (matches || []).filter((k) => String(k).startsWith(safePrefix));
      if (toDelete.length > 0) {
        await this.client.del(...toDelete);
      }
      // Defensive escape hatch: never loop forever on a misbehaving backend.
      guard += 1;
      if (guard > 10000) break;
    } while (cursor !== '0' && cursor !== 0);
  }
}

/** Escape Redis glob metacharacters so a literal prefix cannot become a pattern. */
function escapeRedisGlob(value) {
  return String(value).replace(/([*?[\]\\])/g, '\\$1');
}

// ---------------------------------------------------------------------------
// CacheService
// ---------------------------------------------------------------------------

class CacheService {
  constructor() {
    const requested = (process.env.CACHE_DRIVER || 'memory').toLowerCase();
    const redisDriver = requested === 'redis' ? new RedisDriver() : null;
    if (redisDriver && redisDriver.available) {
      this.driver = redisDriver;
      this.driverName = 'redis';
    } else {
      this.driver = new MemoryDriver();
      this.driverName = 'memory';
      if (redisDriver && redisDriver.error) {
        console.warn(
          `[CacheService] CACHE_DRIVER=redis requested but unavailable — falling back to in-memory. ${redisDriver.error.message || ''}`,
        );
      }
    }
    // Lightweight observability counters (read by /api/metrics + /api/health).
    // Purely additive — no business logic depends on these.
    this.hits = 0;
    this.misses = 0;
    this.errors = 0;

    // Feature flag (Phase 2 rollback): CACHE_ENABLED=false bypasses the cache
    // entirely while preserving the API surface. Default (unset / any value
    // other than "false") keeps the current production behavior — caching ON.
    this.enabled = String(process.env.CACHE_ENABLED ?? '').trim().toLowerCase() !== 'false';

    // Per-key single-flight table — coalesces concurrent misses on the same key
    // so a cache stampede triggers exactly ONE underlying factory execution.
    this.inFlight = new Map();
  }

  /** Cache hit rate as a 0..1 fraction (null when no traffic yet). */
  getHitRate() {
    const total = this.hits + this.misses;
    if (total === 0) return null;
    return this.hits / total;
  }

  /** Snapshot used by the metrics endpoint. */
  getStats() {
    return {
      hits: this.hits,
      misses: this.misses,
      errors: this.errors,
      hitRate: this.getHitRate(),
    };
  }

  /**
   * Read a cached value. Returns null on miss or on any driver error.
   * Callers treat null as "run the DB query" (PostgreSQL fallback).
   */
  async get(key) {
    if (!this.enabled) return null; // CACHE_ENABLED=false → reads go to source of truth
    try {
      const value = await this.driver.get(key);
      if (process.env.NODE_ENV === 'development') {
        const isHit = value !== null && value !== undefined;
        console.log(`[cache:${this.driverName}] ${isHit ? 'HIT ' : 'MISS'} ${key}`);
      }
      if (value === null || value === undefined) {
        this.misses += 1;
        return null;
      }
      this.hits += 1;
      if (typeof value === 'string') {
        try {
          return JSON.parse(value);
        } catch {
          return value; // non-JSON scalar edge case
        }
      }
      return value;
    } catch (err) {
      this.errors += 1;
      if (process.env.NODE_ENV === 'development') {
        console.log(`[cache:${this.driverName}] GET ERROR ${key} — ${err.message}`);
      }
      return null; // cache failure -> caller falls back to PostgreSQL
    }
  }

  /**
   * Write a value to the cache. TTL in seconds. Serializes JSON so the redis
   * driver and the memory driver stay interchangeable.
   *
   * STAMPEDE JITTER (Sprint "load test after fixes"): the effective TTL is
   * jittered +0..+20% of the requested TTL. When dozens of cache entries with
   * the same TTL were written together (e.g. 30 owner dashboards cached during
   * a load-test ramp), their keys expired on the SAME boundary and every
   * expiry triggered a rebuild stampede that saturated the Prisma pool. A
   * random per-write TTL skews each key's expiry so rebuilds spread out
   * instead of thundering in one wave. Behavior for callers is unchanged —
   * values are still valid for at least the requested TTL.
   */
  async set(key, value, ttlSeconds = DEFAULT_TTL_SECONDS, options = {}) {
    if (!this.enabled) return; // CACHE_ENABLED=false → writes become no-ops
    try {
      // options.jitter === false disables the spread-out jitter. The Phase 3
      // subscription gate uses this so its TTL can NEVER drift past the 15s
      // hard cap mandated by the spec. All other callers keep the jitter.
      const effectiveTtl = options.jitter === false
        ? Math.max(1, Math.round(ttlSeconds))
        : Math.max(1, Math.round(ttlSeconds * (1 + Math.random() * 0.2)));
      const serialized = JSON.stringify(value);
      await this.driver.set(key, serialized, effectiveTtl);
      if (process.env.NODE_ENV === 'development') {
        console.log(`[cache:${this.driverName}] SET ${key} (ttl=${ttlSeconds}s,jitter=${effectiveTtl}s)`);
      }
    } catch (err) {
      if (process.env.NODE_ENV === 'development') {
        console.log(`[cache:${this.driverName}] SET ERROR ${key} — ${err.message}`);
      }
    }
  }

  async delete(key) {
    if (!this.enabled) return; // CACHE_ENABLED=false → invalidation is a safe no-op
    try {
      await this.driver.delete(key);
    } catch (err) {
      if (process.env.NODE_ENV === 'development') {
        console.log(`[cache:${this.driverName}] DEL ERROR ${key} — ${err.message}`);
      }
    } finally {
      // Drop any in-flight coalescing entry so the next caller refetches.
      this.inFlight.delete(key);
    }
  }

  async deleteByPrefix(prefix) {
    if (!this.enabled) return; // CACHE_ENABLED=false → invalidation is a safe no-op
    try {
      await this.driver.deleteByPrefix(prefix);
    } catch (err) {
      if (process.env.NODE_ENV === 'development') {
        console.log(`[cache:${this.driverName}] DELPREFIX ERROR ${prefix} — ${err.message}`);
      }
    } finally {
      // Coalesced misses for any key under this prefix must not outlive the
      // invalidation, otherwise a stale factory result could be served.
      if (this.inFlight.size) {
        for (const key of this.inFlight.keys()) {
          if (key.startsWith(prefix)) this.inFlight.delete(key);
        }
      }
    }
  }

  /**
   * getOrSet — serve from cache when present; otherwise run the factory ONCE per
   * concurrent burst (single-flight/coalescing) and store the result.
   *
   * @param {string} key
   * @param {() => Promise<any>} factory - builds the payload from the source of truth
   * @param {number} [ttlSeconds]
   * @returns {Promise<any>} cached value, else the freshly computed value.
   *
   * Failure semantics: every internal step degrades safely. If the cache driver
   * errors the request falls through to the factory; if the factory throws, the
   * error propagates to the caller exactly as it would without a cache layer.
   */
  async getOrSet(key, factory, ttlSeconds = DEFAULT_TTL_SECONDS, options = {}) {
    if (!this.enabled || typeof factory !== 'function') {
      return factory();
    }

    // Single-flight: one in-flight builder per key.
    const alreadyRunning = this.inFlight.get(key);
    if (alreadyRunning) return alreadyRunning;

    const run = (async () => {
      const cached = await this.get(key);
      if (cached !== null && cached !== undefined) return cached;
      const value = await factory();
      if (value !== undefined) {
        // Fire-and-forget write; a driver failure must never break the request.
        this.set(key, value, ttlSeconds, options).catch(() => {});
      }
      return value;
    })();

    this.inFlight.set(key, run);
    run.finally(() => {
      if (this.inFlight.get(key) === run) this.inFlight.delete(key);
    }).catch(() => {});
    return run;
  }
}

// Singleton
const cacheService = new CacheService();

// ---------------------------------------------------------------------------
// Namespaced key builders — m3dl:{area}:{id}:{resource}
// ---------------------------------------------------------------------------

const keys = {
  ownerDashboard: (gymIdOrIds) => {
    const ids = Array.isArray(gymIdOrIds) ? gymIdOrIds : [gymIdOrIds];
    // Multi-gym owners share one aggregated dashboard -> stable sorted key
    return `${PREFIX}:gym:${ids.slice().sort().join(',')}:dashboard`;
  },
  userDashboard: (userId) => `${PREFIX}:user:${userId}:dashboard`,
  coachDashboard: (coachProfileId) => `${PREFIX}:coach:${coachProfileId}:dashboard`,
  conversationParticipants: (conversationId) => `${PREFIX}:conversation:${conversationId}:participants`,
  /**
   * Phase 3 — Owner Dashboard V2 key.
   * Multi-gym owners share ONE aggregated dashboard → the key is built from the
   * STABLE SORTED list of the authorized gym ids so it never depends on the
   * request's iteration order and never collides across owners.
   */
  dashboardV2: (gymIdOrIds) => {
    const ids = Array.isArray(gymIdOrIds) ? gymIdOrIds : [gymIdOrIds];
    const sorted = ids.slice().map(String).sort().join(',');
    return `${PREFIX}:gym:${sorted}:dashboardV2`;
  },
  superDashboardV2: () => `${PREFIX}:super:dashboardV2`,
  /**
   * Phase 3 — financial aggregate keys.
   * scopeType: 'gym' | 'global'. For 'gym', scopeId is the STABLE SORTED list of
   * the authorized gym ids (single- and multi-gym owners are distinct entries).
   * The global scope is used for the super-owner aggregation which must NEVER be
   * served to a gym-scoped read (and vice versa).
   */
  financialDashboard: (scopeType, scopeId, rangeHash) =>
    `${PREFIX}:financial:${scopeType}:${scopeId}:dashboard:${rangeHash}`,
  financialAnalytics: () => `${PREFIX}:financial:global:analytics`,
  /** Phase 3 — trainee progress (auth user id scope + normalized date range). */
  traineeProgress: (userId, rangeHash) => `${PREFIX}:user:${userId}:progress:${rangeHash}`,
  traineeProgressPrefix: (userId) => `${PREFIX}:user:${userId}:progress:`,
  todayWorkout: (userId) => `${PREFIX}:user:${userId}:workoutToday`,
  currentPlan: (userId) => `${PREFIX}:user:${userId}:currentPlan`,
  /** Phase 3 — subscription gate (short-lived, per user, NEVER payment state). */
  subscriptionGate: (userId) => `${PREFIX}:user:${userId}:subscription:gate`,
  /** Phase 3 — per-user notification list + unread count (centralized). */
  notificationsPrefix: (userId) => `${PREFIX}:user:${userId}:notifications`,
  unreadCount: (userId) => `${PREFIX}:user:${userId}:notifications:unread`,
  /** Phase 3 — public / semi-static catalogs (domain-scoped, no user in key). */
  publicCatalog: (domain, variant) => {
    const parts = [PREFIX, 'public', 'global', domain];
    if (variant) parts.push(variant);
    return parts.join(':');
  },
  publicCatalogPrefix: (domain) => `${PREFIX}:public:global:${domain}`,
  /** Sprint 20 — Store delivery-areas catalog (Super-Owner-configured, short TTL). */
  storeDeliveryAreas: () => `${PREFIX}:public:global:store-delivery-areas:active`,
  /** Phase 4 — per-user trainee summary caches (no client-supplied id). */
  waterStatus: (userId) => `${PREFIX}:user:${userId}:waterStatus`,
  traineeWorkoutStats: (userId) => `${PREFIX}:user:${userId}:workoutStats`,
  myStreak: (userId) => `${PREFIX}:user:${userId}:streak`,
  achievements: (userId, variant) => `${PREFIX}:user:${userId}:achievements${variant ? `:${variant}` : ''}`,
  achievementsPrefix: (userId) => `${PREFIX}:user:${userId}:achievements:`,
  /** Phase 4 — per-user yearly streak leaderboard (scope-safe per user). */
  yearlyStreak: (userId, year) => `${PREFIX}:user:${userId}:yearlyStreak:${year}`,
  /** Phase 5 — prefix (with trailing ':') for a user's yearly-streak variants. */
  yearlyStreakPrefix: (userId) => `${PREFIX}:user:${userId}:yearlyStreak:`,
  /** Phase 4 — global aggregates (super-owner/global scope, no PII in key). */
  volunteerCoaches: () => `${PREFIX}:coach:volunteers`,
  superDashboardKpis: () => `${PREFIX}:super:dashboardKpis`,
  superPlatformFinancial: () => `${PREFIX}:financial:global:platformSummary`,
  paymentAnalytics: () => `${PREFIX}:financial:global:paymentAnalytics`,
  applicationStats: () => `${PREFIX}:super:applications:stats`,
  /**
   * Leaderboard key — m3dl:leaderboard:{scopeType}:{scopeId}:{category}:{limit}.
   * scopeType is one of 'coach' | 'gym' | 'global'; scopeId is the coach profile
   * id / gym id / 'all'. The SAME scope (not the same user) reuses the SAME
   * cached result; `limit` participates in the key so different limits never
   * collide. Authorization/scope decisions are resolved per-request by the
   * caller (leaderboard.service) BEFORE providing these values — never cached.
   */
  leaderboard: (scopeType, scopeId, category, limit) => {
    const parts = [PREFIX, 'leaderboard', scopeType, scopeId == null || scopeId === '' ? 'all' : scopeId];
    if (category) parts.push(category);
    if (limit !== undefined && limit !== null) parts.push(String(limit));
    return parts.join(':');
  },
  /** Prefix (with trailing ':') used to invalidate all variants of a scope/category. */
  leaderboardScopePrefix: (scopeType, scopeId, category) => {
    const parts = [PREFIX, 'leaderboard', scopeType, scopeId == null || scopeId === '' ? 'all' : scopeId];
    if (category) parts.push(category);
    return `${parts.join(':')}:`;
  },
  /** Sprint 18 — Freeze summary for an AUTH user id (trainee's own views). */
  freezeSummary: (userId) => `${PREFIX}:user:${userId}:freeze:summary`,
  freezeSummaryPrefix: (userId) => `${PREFIX}:user:${userId}:freeze:`,
  /**
   * Sprint 18 — Freeze management list key.
   * scope: 'gym' (owner) | 'super' (super-owner platform dashboard). For 'gym',
   * scopeId is the SINGLE gym id (never client-supplied — resolved from the
   * owner's own gyms BEFORE the key is built). filterHash covers page/filters so
   * different filter variants never collide.
   */
  freezeList: (scope, scopeId, filterHash) => `${PREFIX}:freeze:list:${scope}:${scopeId}:${filterHash}`,
  freezeListPrefix: (scope, scopeId) => `${PREFIX}:freeze:list:${scope}:${scopeId}:`,
  /** Sprint 18 — Announcement inbox (per user) + unread badge. */
  announcementsInbox: (userId, filterHash) => `${PREFIX}:user:${userId}:announcements:inbox:${filterHash}`,
  announcementsInboxPrefix: (userId) => `${PREFIX}:user:${userId}:announcements:inbox:`,
  announcementsUnread: (userId) => `${PREFIX}:user:${userId}:announcements:unread`,
  /** Sprint 18 — Announcement management list key (scope 'gym' | 'super'). */
  announcementsManage: (scope, scopeId, filterHash) => `${PREFIX}:announcements:${scope}:${scopeId}:${filterHash}`,
  announcementsManagePrefix: (scope, scopeId) => `${PREFIX}:announcements:${scope}:${scopeId}:`,
};

// ---------------------------------------------------------------------------
// Domain invalidation helpers (rare events — extra lookups are acceptable)
// ---------------------------------------------------------------------------

async function logDev(msg) {
  if (process.env.NODE_ENV === 'development') console.log(`[cache] ${msg}`);
}

/**
 * Invalidate an owner's aggregated dashboard for a given gym.
 * Resolves the gym owner, then recomputes the sorted-ids key so multi-gym
 * owners stay coherent (single-gym owner => m3dl:gym:{gymId}:dashboard).
 */
async function invalidateGymDashboard(gymId) {
  if (!gymId) return;
  try {
    const gym = await prisma.gym.findUnique({ where: { id: gymId }, select: { ownerId: true } });
    if (!gym || !gym.ownerId) return;
    const gyms = await prisma.gym.findMany({ where: { ownerId: gym.ownerId }, select: { id: true } });
    const comboKey = keys.ownerDashboard(gyms.map(g => g.id));
    if (comboKey !== keys.ownerDashboard(gymId)) {
      await cacheService.delete(keys.ownerDashboard(gymId));
    }
    await cacheService.delete(comboKey);
    await logDev(`invalidated owner dashboard for gym ${gymId} (owner ${gym.ownerId})`);
  } catch (err) {
    await logDev(`invalidateGymDashboard(${gymId}) error — ${err.message}`);
  }
}

/** Invalidate the dashboards of every gym a trainee belongs to. */
async function invalidateGymDashboardsForTrainee(traineeId) {
  if (!traineeId) return;
  try {
    const links = await prisma.gymTrainee.findMany({ where: { traineeId }, select: { gymId: true } });
    await Promise.all(links.map(l => invalidateGymDashboard(l.gymId)));
  } catch (err) {
    await logDev(`invalidateGymDashboardsForTrainee(${traineeId}) error — ${err.message}`);
  }
}

/** Batch variant for scheduler loops. */
async function invalidateGymDashboardsForTrainees(traineeIds) {
  const uniqueIds = [...new Set(traineeIds.filter(Boolean))];
  if (!uniqueIds.length) return;
  try {
    const links = await prisma.gymTrainee.findMany({
      where: { traineeId: { in: uniqueIds } },
      select: { gymId: true },
    });
    const gymIds = [...new Set(links.map(l => l.gymId))];
    await Promise.all(gymIds.map(gymId => invalidateGymDashboard(gymId)));
  } catch (err) {
    await logDev(`invalidateGymDashboardsForTrainees error — ${err.message}`);
  }
}

/** Invalidate one coach's dashboard. */
async function invalidateCoachDashboardByCoachId(coachProfileId) {
  if (!coachProfileId) return;
  await cacheService.delete(keys.coachDashboard(coachProfileId));
  await logDev(`invalidated coach dashboard ${coachProfileId}`);
}

/** Invalidate dashboards of all ACTIVE coaches for a trainee. */
async function invalidateCoachDashboardsForTrainee(traineeId) {
  if (!traineeId) return;
  try {
    const relations = await prisma.coachTrainee.findMany({
      where: { traineeId, status: 'active' },
      select: { coachId: true },
    });
    await Promise.all(relations.map(r => invalidateCoachDashboardByCoachId(r.coachId)));
  } catch (err) {
    await logDev(`invalidateCoachDashboardsForTrainee(${traineeId}) error — ${err.message}`);
  }
}

/**
 * Invalidate coach dashboards affected by a chat user (message sent / read):
 * - if the user IS a coach -> their own dashboard (unread counters)
 * - if the user IS a trainee -> the dashboards of their active coaches
 */
async function invalidateCoachDashboardsForUsers(userIds) {
  const uniqueIds = [...new Set((userIds || []).filter(Boolean))];
  if (!uniqueIds.length) return;
  try {
    const coachProfiles = await prisma.coachProfile.findMany({
      where: { userId: { in: uniqueIds } },
      select: { id: true },
    });
    await Promise.all(coachProfiles.map(p => invalidateCoachDashboardByCoachId(p.id)));

    const traineeProfiles = await prisma.traineeProfile.findMany({
      where: { userId: { in: uniqueIds } },
      select: { id: true },
    });
    await Promise.all(traineeProfiles.map(t => invalidateCoachDashboardsForTrainee(t.id)));
  } catch (err) {
    await logDev(`invalidateCoachDashboardsForUsers error — ${err.message}`);
  }
}

/** Invalidate the cached participant list of a conversation. */
async function invalidateConversationParticipants(conversationId) {
  if (!conversationId) return;
  await cacheService.delete(keys.conversationParticipants(conversationId));
  await logDev(`invalidated conversation participants ${conversationId}`);
}

/**
 * Invalidate leaderboard caches for ONE scope (all categories + limits unless a
 * `category` is given). Safe no-op when CACHE_ENABLED=false or the prefix is
 * empty. Only ever called AFTER a successful DB commit.
 */
async function invalidateLeaderboard(scopeType, scopeId, category) {
  if (!scopeType || scopeId == null || scopeId === '') return;
  await cacheService.deleteByPrefix(keys.leaderboardScopePrefix(scopeType, scopeId, category));
  await logDev(`invalidated leaderboard ${scopeType}:${scopeId}${category ? `:${category}` : ''}`);
}

/**
 * Invalidates every leaderboard scope the trainee participates in:
 *   - their ACTIVE coach's scope ('coach':{coachProfileId})
 *   - every gym they are linked to ('gym':{gymId})
 * The global scope is left to TTL expiry — a per-trainee write must never
 * invalidate the whole application's leaderboards.
 * Never throws; cache failures degrade to a log line only.
 */
async function invalidateLeaderboardForTrainee(traineeId) {
  if (!traineeId) return;
  try {
    const [coachLinks, gymLinks] = await Promise.all([
      prisma.coachTrainee.findMany({ where: { traineeId, status: 'active' }, select: { coachId: true } }),
      prisma.gymTrainee.findMany({ where: { traineeId }, select: { gymId: true } }),
    ]);
    await Promise.all([
      ...coachLinks.map((l) => invalidateLeaderboard('coach', l.coachId)),
      ...gymLinks.map((l) => invalidateLeaderboard('gym', l.gymId)),
    ]);
  } catch (err) {
    await logDev(`invalidateLeaderboardForTrainee(${traineeId}) error — ${err.message}`);
  }
}

/**
 * Resolve an AUTH user id → their trainee profile and invalidate every
 * leaderboard scope they participate in. Used for display-field writes
 * (name / avatar) that change the cached leaderboard payload. Never throws.
 */
async function invalidateLeaderboardForUser(userId) {
  if (!userId) return;
  try {
    const profile = await prisma.traineeProfile.findUnique({
      where: { userId },
      select: { id: true },
    });
    if (profile && profile.id) {
      await invalidateLeaderboardForTrainee(profile.id);
    }
  } catch (err) {
    await logDev(`invalidateLeaderboardForUser(${userId}) error — ${err.message}`);
  }
}

// ---------------------------------------------------------------------------
// Phase 3 — domain invalidation helpers (only ever called AFTER a successful
// DB commit; never throw into a request — all failures degrade to a log line).
// ---------------------------------------------------------------------------

/** Resolve the stable sorted gym-id set for one owner (single lookups only). */
async function resolveSortedGymIdsForOwner(ownerId) {
  if (!ownerId) return [];
  const gyms = await prisma.gym.findMany({ where: { ownerId }, select: { id: true } });
  return gyms.map((g) => g.id).sort();
}

/**
 * Invalidate the owner Dashboard V2 keys that contain this gym. The prefix
 * `m3dl:gym:{gymId}` (deliberately WITHOUT a trailing colon) matches the
 * single-gym key `…:gym:{gymId}:dashboardV2` AND every sorted multi-gym combo
 * that embeds the gym (sorted order guarantees the gym appears right after the
 * opening brace), while never matching another owner's gym id.
 */
async function invalidateDashboardV2ForGym(gymId) {
  if (!gymId) return;
  try {
    await cacheService.deleteByPrefix(`${PREFIX}:gym:${gymId}`);
    await logDev(`invalidated dashboard V2 for gym ${gymId}`);
  } catch (err) {
    await logDev(`invalidateDashboardV2ForGym(${gymId}) error — ${err.message}`);
  }
}

/** Invalidate the single global super-owner Dashboard V2 key and the super-owner
 * gym-dashboard KPI cards (both are global super-owner aggregates; every trigger
 * that changes one count can change the other, so they are invalidated together).
 * Phase 5 — the legacy super-owner dashboard (owner.controller getDashboard for
 * a super_owner, keyed m3dl:user:{id}:dashboard) is the SAME global aggregate, so
 * it is invalidated together with the V2/KPI caches (rare global events make the
 * extra DB lookup acceptable). */
async function invalidateSuperDashboardV2() {
  try {
    await Promise.all([
      cacheService.delete(keys.superDashboardV2()),
      cacheService.delete(keys.superDashboardKpis()),
      invalidateSuperOwnerLegacyDashboards(),
    ]);
    await logDev('invalidated super-owner dashboard V2 + KPI caches');
  } catch (err) {
    await logDev(`invalidateSuperDashboardV2 error — ${err.message}`);
  }
}

/** Phase 5 — drop the legacy per-user global dashboards of every super_owner.
 * Never throws; a lookup failure degrades to a log line only. */
async function invalidateSuperOwnerLegacyDashboards() {
  try {
    const owners = await prisma.user.findMany({
      where: { role: 'super_owner' },
      select: { id: true },
    });
    await Promise.all(
      owners.map((u) => cacheService.delete(keys.userDashboard(u.id))),
    );
    await logDev(`invalidated ${owners.length} super-owner legacy dashboard(s)`);
  } catch (err) {
    await logDev(`invalidateSuperOwnerLegacyDashboards error — ${err.message}`);
  }
}

/**
 * Invalidate all financial aggregate keys touched by a financial/payment/
 * subscription write for one gym. Covers:
 *   - the gym's own scoped dashboard variants,
 *   - the owner's multi-gym combo keys (resolved via the owner lookup),
 *   - the global super-owner analytics (any financial row changes it).
 * The global financial prefix is deleted because the super-owner global
 * aggregates re-read every FinancialRecord — correctness requires it, this is
 * NOT a blanket "delete everything" call.
 */
async function invalidateFinancialForGym(gymId) {
  if (!gymId) return;
  try {
    await cacheService.deleteByPrefix(`${PREFIX}:financial:gym:${gymId}`);
    const gym = await prisma.gym.findUnique({ where: { id: gymId }, select: { ownerId: true } });
    if (gym && gym.ownerId) {
      const sorted = await resolveSortedGymIdsForOwner(gym.ownerId);
      if (sorted.length > 1) {
        const combo = sorted.join(',');
        if (!combo.startsWith(`${gymId},`)) {
          await cacheService.deleteByPrefix(`${PREFIX}:financial:gym:${combo}:`);
        }
      }
    }
    await cacheService.deleteByPrefix(`${PREFIX}:financial:global:`);
    await logDev(`invalidated financial aggregates for gym ${gymId}`);
  } catch (err) {
    await logDev(`invalidateFinancialForGym(${gymId}) error — ${err.message}`);
  }
}

/** Invalidate the trainee progress payloads for an AUTH user id. */
async function invalidateTraineeProgress(userId) {
  if (!userId) return;
  await cacheService.deleteByPrefix(keys.traineeProgressPrefix(userId));
}

/** Invalidate today's workout snapshot for an AUTH user id. */
async function invalidateTodaysWorkout(userId) {
  if (!userId) return;
  await cacheService.delete(keys.todayWorkout(userId));
}

/** Invalidate the current-plan snapshot for an AUTH user id. */
async function invalidateCurrentPlan(userId) {
  if (!userId) return;
  await cacheService.delete(keys.currentPlan(userId));
}

/**
 * Phase 5 — a Plan/PlanExercise mutation changes the cached "current plan" and
 * "today's workout" snapshots of EVERY trainee currently assigned that plan.
 * Rare event — the extra lookups are acceptable. Only ever called AFTER a
 * successful DB commit; never throws (failures degrade to a log line).
 */
async function invalidatePlanDependents(planId) {
  if (!planId) return;
  try {
    const assignments = await prisma.assignedPlan.findMany({
      where: { planId, isActive: true },
      select: { traineeId: true },
    });
    if (!assignments.length) return;
    const traineeIds = [...new Set(assignments.map((a) => a.traineeId))];
    const profiles = await prisma.traineeProfile.findMany({
      where: { id: { in: traineeIds } },
      select: { userId: true },
    });
    await Promise.all(
      profiles
        .map((p) => p.userId)
        .filter(Boolean)
        .flatMap((userId) => [
          cacheService.delete(keys.currentPlan(userId)),
          cacheService.delete(keys.todayWorkout(userId)),
        ]),
    );
    await logDev(`invalidated plan dependents for plan ${planId}`);
  } catch (err) {
    await logDev(`invalidatePlanDependents(${planId}) error — ${err.message}`);
  }
}

/** Invalidate the short-lived subscription gate for an AUTH user id. */
async function invalidateSubscriptionGate(userId) {
  if (!userId) return;
  await cacheService.delete(keys.subscriptionGate(userId));
}

/**
 * Central Phase 3 notification invalidation — list caches (ALL filter variants)
 * + unread count for one recipient. Used by notification.service notifyUser()
 * and notifications.controller mutations so the logic lives in ONE place.
 */
async function invalidateNotificationCache(userId) {
  if (!userId) return;
  await Promise.all([
    cacheService.delete(keys.unreadCount(userId)),
    cacheService.deleteByPrefix(`${keys.notificationsPrefix(userId)}:`),
  ]);
}

/**
 * Phase 3 — a payment/subscription write for a trainee touches many caches.
 * Resolve everything from the trainee profile id once and invalidate:
 *   subscription gate (user), dashboard V2 + legacy dashboards (each gym),
 *   financial aggregates (each gym), and the global super-owner aggregates.
 */
async function invalidatePaymentSubscriptionWrite(traineeProfileId) {
  if (!traineeProfileId) return;
  try {
    const profile = await prisma.traineeProfile.findUnique({
      where: { id: traineeProfileId },
      select: { userId: true, gymLinks: { select: { gymId: true } } },
    });
    if (!profile) return;
    await cacheService.delete(keys.subscriptionGate(profile.userId));
    const gymIds = profile.gymLinks.map((l) => l.gymId);
    await Promise.all([
      ...gymIds.map((g) => invalidateGymDashboard(g)),
      ...gymIds.map((g) => invalidateDashboardV2ForGym(g)),
      ...gymIds.map((g) => invalidateFinancialForGym(g)),
    ]);
    await invalidateSuperDashboardV2();
    await logDev(`invalidated payment/subscription caches for trainee ${traineeProfileId}`);
  } catch (err) {
    await logDev(`invalidatePaymentSubscriptionWrite(${traineeProfileId}) error — ${err.message}`);
  }
}

/** Resolve a trainee profile id → auth user id and invalidate the gate. */
async function invalidateSubscriptionGateForTraineeProfile(traineeProfileId) {
  if (!traineeProfileId) return;
  try {
    const profile = await prisma.traineeProfile.findUnique({
      where: { id: traineeProfileId },
      select: { userId: true },
    });
    if (profile && profile.userId) {
      await cacheService.delete(keys.subscriptionGate(profile.userId));
    }
  } catch (err) {
    await logDev(`invalidateSubscriptionGateForTraineeProfile(${traineeProfileId}) error — ${err.message}`);
  }
}

/** Invalidate a public/semi-static catalog domain (exercises/muscles/tips/legal). */
async function invalidatePublicCatalog(domain) {
  if (!domain) return;
  await cacheService.deleteByPrefix(keys.publicCatalogPrefix(domain));
}

// ---------------------------------------------------------------------------
// Phase 4 — domain invalidation helpers (only ever called AFTER a successful
// DB commit; never throw — failures degrade to a log line).
// ---------------------------------------------------------------------------

/** Clear the short-lived per-user trainee summary caches (water/stats/streak). */
async function invalidateUserSummaryCaches(userId) {
  if (!userId) return;
  await Promise.all([
    cacheService.delete(keys.waterStatus(userId)),
    cacheService.delete(keys.traineeWorkoutStats(userId)),
    cacheService.delete(keys.myStreak(userId)),
    // Phase 5 — a workout write changes the user's yearly-streak leaderboard, so
    // every year variant of that per-user snapshot is stale too. Prefix delete is
    // exact per user (a rare per-mutation event; historical years are harmless to
    // drop — they never contain cross-user data).
    cacheService.deleteByPrefix(keys.yearlyStreakPrefix(userId)),
  ]);
}

/** Volunteer-coach list changed (coach linked/unlinked/left a gym). */
async function invalidateVolunteerCoaches() {
  await cacheService.delete(keys.volunteerCoaches());
}

/** Owner-application counts changed (submit/approve/reject). */
async function invalidateApplicationStats() {
  await cacheService.delete(keys.applicationStats());
}

/** A user's achievements snapshot changed (prefix delete covers all variants). */
async function invalidateAchievements(userId) {
  if (!userId) return;
  await cacheService.deleteByPrefix(keys.achievementsPrefix(userId));
}

// ---------------------------------------------------------------------------
// Sprint 18 — Freeze cache invalidation (scoped; never a global flush)
// ---------------------------------------------------------------------------

/**
 * Invalidate every cached view affected by a freeze change for one trainee.
 * Scope is derived inside this helper (post-auth): the affected views are
 *   - the trainee's own freeze summary (user-scoped prefix)
 *   - the owner freeze-management list of the trainee's gym (gym-scoped)
 *   - the super-owner platform freeze dashboard (super-scoped)
 *   - the coach dashboard snapshot (coach trainee list, frozen badge)
 * All invalidations are scoped prefixes — no global flush. Called ONLY after
 * a successful DB commit; never throws.
 */
async function invalidateFreezeForTrainee(traineeProfileId, options = {}) {
  if (!traineeProfileId) return;
  try {
    const profile = await prisma.traineeProfile.findUnique({
      where: { id: traineeProfileId },
      select: { userId: true, gymLinks: { select: { gymId: true } }, coachRelations: { where: { status: 'active' }, select: { coachId: true } } },
    });
    if (!profile) return;

    const tasks = [];
    if (profile.userId) {
      tasks.push(cacheService.deleteByPrefix(keys.freezeSummaryPrefix(profile.userId)));
    }
    const gymIds = (options.gymIds && options.gymIds.length)
      ? options.gymIds
      : profile.gymLinks.map((l) => l.gymId);
    for (const gymId of gymIds) {
      tasks.push(cacheService.deleteByPrefix(keys.freezeListPrefix('gym', gymId)));
    }
    tasks.push(cacheService.deleteByPrefix(keys.freezeListPrefix('super', 'all')));
    profile.coachRelations.forEach((c) => {
      tasks.push(cacheService.delete(keys.coachDashboard(c.coachId)));
    });
    await Promise.all(tasks);
    await logDev(`invalidated freeze caches for trainee ${traineeProfileId}`);
  } catch (err) {
    await logDev(`invalidateFreezeForTrainee(${traineeProfileId}) error — ${err.message}`);
  }
}

/** Invalidate the super-owner platform freeze dashboard (any freeze write). */
async function invalidateSuperFreezeDashboard() {
  await cacheService.deleteByPrefix(keys.freezeListPrefix('super', 'all'));
}

/** Invalidate one gym's freeze management lists (owner scope). */
async function invalidateGymFreezeLists(gymId) {
  if (!gymId) return;
  await cacheService.deleteByPrefix(keys.freezeListPrefix('gym', gymId));
}

// ---------------------------------------------------------------------------
// Sprint 18 — Announcement cache invalidation (scoped; never a global flush)
// ---------------------------------------------------------------------------

/** Invalidate a user's announcement inbox + unread badge caches. */
async function invalidateAnnouncementsForUser(userId) {
  if (!userId) return;
  await Promise.all([
    cacheService.deleteByPrefix(keys.announcementsInboxPrefix(userId)),
    cacheService.delete(keys.announcementsUnread(userId)),
  ]);
}

/** Invalidate announcement management lists (gym scope + super-platform scope). */
async function invalidateAnnouncementManagement({ gymIds, superScope }) {
  const tasks = [];
  const scopes = [];
  if (gymIds && gymIds.length) {
    gymIds.forEach((g) => scopes.push(['gym', g]));
  }
  if (superScope) scopes.push(['super', 'all']);
  scopes.forEach(([scope, scopeId]) => {
    tasks.push(cacheService.deleteByPrefix(keys.announcementsManagePrefix(scope, scopeId)));
  });
  await Promise.all(tasks);
}

/** Invalidate announcement caches for a list of recipient auth user ids. */
async function invalidateAnnouncementsForUsers(userIds) {
  if (!userIds || !userIds.length) return;
  const unique = [...new Set(userIds.filter(Boolean))];
  await Promise.all(unique.map((id) => invalidateAnnouncementsForUser(id)));
}

// Export the singleton instance so callers can also use primitives directly.
module.exports = cacheService;
module.exports.keys = keys;
module.exports.PREFIX = PREFIX;
module.exports.DEFAULT_TTL_SECONDS = DEFAULT_TTL_SECONDS;
module.exports.DASHBOARD_TTL = DASHBOARD_TTL;
module.exports.CONVERSATION_PARTICIPANTS_TTL = CONVERSATION_PARTICIPANTS_TTL;
module.exports.MemoryDriver = MemoryDriver;
module.exports.RedisDriver = RedisDriver;
module.exports.CacheService = CacheService;
module.exports.invalidateGymDashboard = invalidateGymDashboard;
module.exports.invalidateGymDashboardsForTrainee = invalidateGymDashboardsForTrainee;
module.exports.invalidateGymDashboardsForTrainees = invalidateGymDashboardsForTrainees;
module.exports.invalidateCoachDashboardByCoachId = invalidateCoachDashboardByCoachId;
module.exports.invalidateCoachDashboardsForTrainee = invalidateCoachDashboardsForTrainee;
module.exports.invalidateCoachDashboardsForUsers = invalidateCoachDashboardsForUsers;
module.exports.invalidateConversationParticipants = invalidateConversationParticipants;
module.exports.invalidateLeaderboard = invalidateLeaderboard;
module.exports.invalidateLeaderboardForTrainee = invalidateLeaderboardForTrainee;
module.exports.invalidateLeaderboardForUser = invalidateLeaderboardForUser;
module.exports.invalidateDashboardV2ForGym = invalidateDashboardV2ForGym;
module.exports.invalidateSuperDashboardV2 = invalidateSuperDashboardV2;
module.exports.invalidateFinancialForGym = invalidateFinancialForGym;
module.exports.invalidateTraineeProgress = invalidateTraineeProgress;
module.exports.invalidateTodaysWorkout = invalidateTodaysWorkout;
module.exports.invalidateCurrentPlan = invalidateCurrentPlan;
module.exports.invalidatePlanDependents = invalidatePlanDependents;
module.exports.invalidateSubscriptionGate = invalidateSubscriptionGate;
module.exports.invalidateNotificationCache = invalidateNotificationCache;
module.exports.invalidatePaymentSubscriptionWrite = invalidatePaymentSubscriptionWrite;
module.exports.invalidateSubscriptionGateForTraineeProfile = invalidateSubscriptionGateForTraineeProfile;
module.exports.invalidatePublicCatalog = invalidatePublicCatalog;
module.exports.invalidateUserSummaryCaches = invalidateUserSummaryCaches;
module.exports.invalidateVolunteerCoaches = invalidateVolunteerCoaches;
module.exports.invalidateApplicationStats = invalidateApplicationStats;
module.exports.invalidateAchievements = invalidateAchievements;
// Sprint 18 — Freeze + Announcement invalidators
module.exports.invalidateFreezeForTrainee = invalidateFreezeForTrainee;
module.exports.invalidateSuperFreezeDashboard = invalidateSuperFreezeDashboard;
module.exports.invalidateGymFreezeLists = invalidateGymFreezeLists;
module.exports.invalidateAnnouncementsForUser = invalidateAnnouncementsForUser;
module.exports.invalidateAnnouncementManagement = invalidateAnnouncementManagement;
module.exports.invalidateAnnouncementsForUsers = invalidateAnnouncementsForUsers;
module.exports.DASHBOARD_V2_TTL = DASHBOARD_V2_TTL;
module.exports.FINANCIAL_TTL = FINANCIAL_TTL;
module.exports.PROGRESS_TTL = PROGRESS_TTL;
module.exports.TODAY_WORKOUT_TTL = TODAY_WORKOUT_TTL;
module.exports.CURRENT_PLAN_TTL = CURRENT_PLAN_TTL;
module.exports.SUBSCRIPTION_GATE_TTL = SUBSCRIPTION_GATE_TTL;
module.exports.EXERCISES_TTL = EXERCISES_TTL;
module.exports.MUSCLES_TTL = MUSCLES_TTL;
module.exports.TIPS_TTL = TIPS_TTL;
module.exports.LEGAL_TTL = LEGAL_TTL;
module.exports.GYM_CATALOG_TTL = GYM_CATALOG_TTL;
module.exports.PUBLIC_COACH_LIST_TTL = PUBLIC_COACH_LIST_TTL;
module.exports.PACKAGES_TTL = PACKAGES_TTL;
module.exports.EXERCISE_GUIDES_TTL = EXERCISE_GUIDES_TTL;
module.exports.WATER_STATUS_TTL = WATER_STATUS_TTL;
module.exports.WORKOUT_STATS_TTL = WORKOUT_STATS_TTL;
module.exports.STREAK_TTL = STREAK_TTL;
module.exports.SUPER_DASHBOARD_KPIS_TTL = SUPER_DASHBOARD_KPIS_TTL;
module.exports.ACHIEVEMENTS_TTL = ACHIEVEMENTS_TTL;
module.exports.APPLICATION_STATS_TTL = APPLICATION_STATS_TTL;
module.exports.YEARLY_STREAK_TTL = YEARLY_STREAK_TTL;
// Sprint 18 — Freeze + Announcement TTL exports
module.exports.FREEZE_SUMMARY_TTL = FREEZE_SUMMARY_TTL;
module.exports.FREEZE_LIST_TTL = FREEZE_LIST_TTL;
module.exports.ANNOUNCEMENT_INBOX_TTL = ANNOUNCEMENT_INBOX_TTL;
module.exports.ANNOUNCEMENT_UNREAD_TTL = ANNOUNCEMENT_UNREAD_TTL;
module.exports.ANNOUNCEMENT_MANAGE_TTL = ANNOUNCEMENT_MANAGE_TTL;