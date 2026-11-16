/**
 * Notifications Controller — Sprint 17.9
 * Per-user notifications with categories, priorities, archive, preferences, and real-time.
 *
 * PERFORMANCE (FIX 2): the two hot read endpoints are cached per user:
 *   - m3dl:user:{userId}:notifications:{filterHash}   → list (TTL 30s)
 *   - m3dl:user:{userId}:notifications:unread          → unread count (TTL 15s)
 * Every mutation (create / mark read / mark all / archive / delete / bulk
 * delete) invalidates BOTH keys so fresh data is served immediately.
 * Cache failures degrade to the original DB queries — never to an error.
 */
const crypto = require('crypto');
const prisma = require('../config/prisma');
const asyncHandler = require('../middlewares/asyncHandler');
const AppError = require('../utils/AppError');
const { success } = require('../utils/response');
const { parsePagination } = require('../utils/pagination');
const cacheService = require('../services/cache.service');
// SECURITY: manual creation must apply the SAME actionUrl validation as
// notifyUser() — before this, any authenticated caller could persist a raw
// actionUrl (javascript:, //host, ..) that the Notification Center would then
// navigate to on click (stored-XSS / phishing vector).
const { validateActionUrl } = require('../services/notification.service');

const VALID_CATEGORIES = [
  'system', 'payments', 'memberships', 'coaches', 'trainees',
  'chat', 'broadcasts', 'reports', 'security',
];

const VALID_PRIORITIES = ['low', 'normal', 'high', 'urgent'];

// Sprint 17.10.3 — chat sound settings
const VALID_SOUND_IDS = ['default', 'pop', 'chime', 'none'];
const DEFAULT_SOUND_ID = 'default';
const DEFAULT_SOUND_VOLUME = 0.7;
const MIN_VOLUME = 0.0;
const MAX_VOLUME = 1.0;

// FIX 2 — notification cache keys & TTLs
// TTL tuned by the "after fixes" campaign (target-1000): at 1,000 VUs the
// per-user lists were rebuilt too often, adding ~2 queries/request to the
// pool queue. Longer TTL + the global TTL jitter (cache.service.js) cut
// rebuild frequency; staleness is bounded by the values below.
const NOTIFICATIONS_CACHE_TTL = 120; // list cache
const UNREAD_CACHE_TTL = 30;         // unread-count cache
const notificationsPrefix = (userId) => `m3dl:user:${userId}:notifications`;
const unreadCountKey = (userId) => `${notificationsPrefix(userId)}:unread`;

/**
 * Cache key for a paginated/filtered notifications list.
 * The filter hash guarantees users never receive another filter's results,
 * even though the cache is still fully invalidated by any mutation.
 */
function buildListCacheKey(userId, query = {}) {
  const { page, limit } = parsePagination(query);
  const filter = {
    page,
    limit,
    category: query.category || 'all',
    read: query.read || undefined,
    archived: query.archived || undefined,
    priority: query.priority || undefined,
    sort: query.sort || 'newest',
    search: query.search || undefined,
    period: query.period || undefined,
  };
  const hash = crypto.createHash('sha256').update(JSON.stringify(filter)).digest('hex').slice(0, 16);
  return `${notificationsPrefix(userId)}:${hash}`;
}

/** Invalidate list cache (all filters) + unread count for one user.
 * Phase 3 — delegates to the CENTRAL helper in cache.service so the exact same
 * keys are used by notifications.controller and notification.service (the
 * recipient-side invalidation gap was in notifyUser, fixed centrally there). */
async function invalidateNotificationCache(userId) {
  if (!userId) return;
  await cacheService.invalidateNotificationCache(userId);
}

/**
 * Validate + normalize chat sound settings from request body.
 * Returns { chatSoundEnabled, chatSoundVolume, chatSoundId } or throws.
 */
function normalizeChatSoundSettings(body) {
  const out = {};

  if (body.chatSoundEnabled !== undefined) {
    if (typeof body.chatSoundEnabled !== 'boolean') {
      throw new AppError('chatSoundEnabled must be a boolean', 400, 'VALIDATION_ERROR');
    }
    out.chatSoundEnabled = body.chatSoundEnabled;
  }

  if (body.chatSoundVolume !== undefined) {
    const vol = Number(body.chatSoundVolume);
    if (Number.isNaN(vol) || vol < MIN_VOLUME || vol > MAX_VOLUME) {
      throw new AppError(`chatSoundVolume must be between ${MIN_VOLUME} and ${MAX_VOLUME}`, 400, 'VALIDATION_ERROR');
    }
    out.chatSoundVolume = vol;
  }

  if (body.chatSoundId !== undefined) {
    if (!VALID_SOUND_IDS.includes(body.chatSoundId)) {
      throw new AppError('chatSoundId must be one of: default, pop, chime, none', 400, 'VALIDATION_ERROR');
    }
    out.chatSoundId = body.chatSoundId;
  }

  return out;
}

/**
 * GET /notifications
 * List notifications for the authenticated user with filters, search, sort, pagination.
 */
const listNotifications = asyncHandler(async (req, res) => {
  const userId = req.user.id;
  const {
    category,
    read,
    archived,
    search,
    sort = 'newest',
    priority,
    period,
  } = req.query;

  const { page, limit, skip, take } = parsePagination(req.query);

  // FIX 2 — cache-first: repeat reads within 30s hit the cache (0 DB queries).
  const cacheKey = buildListCacheKey(userId, req.query);
  const cached = await cacheService.get(cacheKey);
  if (cached && Array.isArray(cached.notifications)) {
    return success(res, cached, 'Notifications loaded', 200, {
      page: cached.page,
      limit: cached.limit,
      total: cached.total,
      hasMore: cached.page * cached.limit < cached.total,
      pages: cached.pages,
    });
  }

  const where = { userId };

  // Category filter
  if (category && category !== 'all' && VALID_CATEGORIES.includes(category)) {
    where.category = category;
  }

  // Read filter
  if (read === 'true') where.isRead = true;
  else if (read === 'false') where.isRead = false;

  // Archived filter (default: exclude archived unless explicitly requested)
  if (archived === 'true') where.isArchived = true;
  else if (archived !== 'true') where.isArchived = false;

  // Priority filter
  if (priority && VALID_PRIORITIES.includes(priority)) {
    where.priority = priority;
  }

  // Search
  if (search) {
    where.OR = [
      { title: { contains: search, mode: 'insensitive' } },
      { message: { contains: search, mode: 'insensitive' } },
    ];
  }

  // Period filter
  if (period) {
    const now = new Date();
    if (period === 'today') {
      const start = new Date(now.getFullYear(), now.getMonth(), now.getDate());
      where.createdAt = { gte: start };
    } else if (period === 'week') {
      const start = new Date(now.getTime() - 7 * 24 * 60 * 60 * 1000);
      where.createdAt = { gte: start };
    } else if (period === 'month') {
      const start = new Date(now.getFullYear(), now.getMonth(), 1);
      where.createdAt = { gte: start };
    }
  }

  // Sort
  let orderBy = { createdAt: 'desc' };
  if (sort === 'oldest') orderBy = { createdAt: 'asc' };
  else if (sort === 'priority') orderBy = [{ priority: 'desc' }, { createdAt: 'desc' }];

  const [notifications, total] = await Promise.all([
    prisma.notification.findMany({
      where,
      orderBy,
      skip,
      take,
    }),
    prisma.notification.count({ where }),
  ]);

  // Batch unread count for the user (single query, no N+1)
  const unreadCount = await prisma.notification.count({
    where: { userId, isRead: false, isArchived: false },
  });

  const payload = {
    notifications,
    total,
    page,
    limit,
    pages: Math.ceil(total / take),
    unreadCount,
  };

  // FIX 2 — populate cache on miss (best-effort; failures fall back to DB).
  await cacheService.set(cacheKey, payload, NOTIFICATIONS_CACHE_TTL);

  success(res, payload, 'Notifications loaded', 200, {
    page, limit, total, hasMore: page * take < total, pages: Math.ceil(total / take),
  });
});

/**
 * GET /notifications/unread-count
 * Returns the unread notification count for the user.
 */
const getUnreadCount = asyncHandler(async (req, res) => {
  const userId = req.user.id;

  // FIX 2 — cache-first: unread count is very hot (nav badge polls).
  const countKey = unreadCountKey(userId);
  const cached = await cacheService.get(countKey);
  if (cached && typeof cached === 'object' && Number.isFinite(cached.count)) {
    return success(res, cached, 'Unread count loaded');
  }

  const count = await prisma.notification.count({
    where: { userId, isRead: false, isArchived: false },
  });
  const payload = { count, unread: count };

  // FIX 2 — populate cache on miss (shorter TTL = fresher badge).
  await cacheService.set(countKey, payload, UNREAD_CACHE_TTL);

  success(res, payload, 'Unread count loaded');
});

/**
 * PUT /notifications/:id/read
 * Mark a single notification as read.
 */
const markAsRead = asyncHandler(async (req, res) => {
  const { id } = req.params;
  const userId = req.user.id;

  const notification = await prisma.notification.findFirst({
    where: { id, userId },
  });

  if (!notification) {
    throw new AppError('Notification not found', 404, 'NOT_FOUND');
  }

  const updated = await prisma.notification.update({
    where: { id },
    data: { isRead: true },
  });

  // FIX 2 — read status changed ⇒ list + unread count are stale.
  await invalidateNotificationCache(userId);

  // Emit real-time update to the user's socket room
  if (req.io) {
    req.io.to(userId).emit('notification:read', { id, isRead: true });
  }

  success(res, updated, 'Notification marked as read');
});

/**
 * PUT /notifications/read-all
 * Mark all notifications as read for the user.
 */
const markAllAsRead = asyncHandler(async (req, res) => {
  const userId = req.user.id;

  const result = await prisma.notification.updateMany({
    where: { userId, isRead: false },
    data: { isRead: true },
  });

  // FIX 2 — all read states changed ⇒ invalidate list + unread count.
  await invalidateNotificationCache(userId);

  // Emit real-time update
  if (req.io) {
    req.io.to(userId).emit('notification:read-all', { count: result.count });
  }

  success(res, { count: result.count }, 'All notifications marked as read');
});

/**
 * PUT /notifications/:id/archive
 * Archive a single notification.
 */
const archiveNotification = asyncHandler(async (req, res) => {
  const { id } = req.params;
  const userId = req.user.id;

  const notification = await prisma.notification.findFirst({
    where: { id, userId },
  });

  if (!notification) {
    throw new AppError('Notification not found', 404, 'NOT_FOUND');
  }

  const updated = await prisma.notification.update({
    where: { id },
    data: { isArchived: true },
  });

  // FIX 2 — archive changes visibility ⇒ invalidate list + unread count.
  await invalidateNotificationCache(userId);

  if (req.io) {
    req.io.to(userId).emit('notification:archived', { id, isArchived: true });
  }

  success(res, updated, 'Notification archived');
});

/**
 * DELETE /notifications/:id
 * Delete a single notification.
 */
const deleteNotification = asyncHandler(async (req, res) => {
  const { id } = req.params;
  const userId = req.user.id;

  const notification = await prisma.notification.findFirst({
    where: { id, userId },
  });

  if (!notification) {
    throw new AppError('Notification not found', 404, 'NOT_FOUND');
  }

  await prisma.notification.delete({ where: { id } });

  // FIX 2 — item deleted ⇒ invalidate list + unread count.
  await invalidateNotificationCache(userId);

  if (req.io) {
    req.io.to(userId).emit('notification:deleted', { id });
  }

  success(res, null, 'Notification deleted');
});

/**
 * DELETE /notifications
 * Bulk delete notifications (by ids or all).
 */
const bulkDeleteNotifications = asyncHandler(async (req, res) => {
  const userId = req.user.id;
  const { ids } = req.body || {};

  let result;
  if (Array.isArray(ids) && ids.length > 0) {
    result = await prisma.notification.deleteMany({
      where: { id: { in: ids }, userId },
    });
  } else {
    result = await prisma.notification.deleteMany({
      where: { userId, isArchived: false },
    });
  }

  // FIX 2 — bulk change ⇒ invalidate list + unread count.
  await invalidateNotificationCache(userId);

  if (req.io) {
    req.io.to(userId).emit('notification:bulk-deleted', { count: result.count });
  }

  success(res, { count: result.count }, 'Notifications deleted');
});

/**
 * POST /notifications
 * Create a notification for a user (internal/system use).
 */
const createNotification = asyncHandler(async (req, res) => {
  const { userId, title, message, category = 'system', priority = 'normal', actionUrl, metadata } = req.body;

  if (!userId || !title || !message) {
    throw new AppError('userId, title, and message are required', 400, 'VALIDATION_ERROR');
  }

  if (!VALID_CATEGORIES.includes(category)) {
    throw new AppError('Invalid category', 400, 'VALIDATION_ERROR');
  }

  if (!VALID_PRIORITIES.includes(priority)) {
    throw new AppError('Invalid priority', 400, 'VALIDATION_ERROR');
  }

  // Throws 400 on a disallowed actionUrl (javascript:, //host, "..", "#",
  // non-page paths) — identical rules to notifyUser(). undefined/null pass.
  const cleanActionUrl = validateActionUrl(actionUrl);

  const notification = await prisma.notification.create({
    data: {
      userId,
      title,
      message,
      category,
      priority,
      actionUrl: cleanActionUrl || null,
      metadata: metadata ? JSON.stringify(metadata) : null,
    },
  });

  // FIX 2 — new item ⇒ invalidate the recipient's list + unread count.
  await invalidateNotificationCache(userId);

  // Emit real-time new notification
  if (req.io) {
    req.io.to(userId).emit('notification:new', notification);
  }

  success(res, notification, 'Notification created', 201);
});

/**
 * GET /notifications/preferences
 * Get the user's notification preferences.
 */
const getPreferences = asyncHandler(async (req, res) => {
  const userId = req.user.id;

  let prefs = await prisma.notificationPreference.findUnique({
    where: { userId },
  });

  if (!prefs) {
    prefs = await prisma.notificationPreference.create({
      data: { userId },
    });
  }

  success(res, prefs, 'Notification preferences loaded');
});

/**
 * PUT /notifications/preferences
 * Update the user's notification preferences.
 */
const updatePreferences = asyncHandler(async (req, res) => {
  const userId = req.user.id;
  const { email, push, payments, chat, broadcast, security, membership } = req.body;

  // Sprint 17.10.3 — validate + normalize chat sound settings
  const sound = normalizeChatSoundSettings(req.body);

  const prefs = await prisma.notificationPreference.upsert({
    where: { userId },
    create: {
      userId,
      email: email !== undefined ? email : true,
      push: push !== undefined ? push : true,
      payments: payments !== undefined ? payments : true,
      chat: chat !== undefined ? chat : true,
      broadcast: broadcast !== undefined ? broadcast : true,
      security: security !== undefined ? security : true,
      membership: membership !== undefined ? membership : true,
      chatSoundEnabled: sound.chatSoundEnabled !== undefined ? sound.chatSoundEnabled : true,
      chatSoundVolume: sound.chatSoundVolume !== undefined ? sound.chatSoundVolume : DEFAULT_SOUND_VOLUME,
      chatSoundId: sound.chatSoundId !== undefined ? sound.chatSoundId : DEFAULT_SOUND_ID,
    },
    update: {
      ...(email !== undefined && { email }),
      ...(push !== undefined && { push }),
      ...(payments !== undefined && { payments }),
      ...(chat !== undefined && { chat }),
      ...(broadcast !== undefined && { broadcast }),
      ...(security !== undefined && { security }),
      ...(membership !== undefined && { membership }),
      ...(sound.chatSoundEnabled !== undefined && { chatSoundEnabled: sound.chatSoundEnabled }),
      ...(sound.chatSoundVolume !== undefined && { chatSoundVolume: sound.chatSoundVolume }),
      ...(sound.chatSoundId !== undefined && { chatSoundId: sound.chatSoundId }),
    },
  });

  success(res, prefs, 'Notification preferences updated');
});

module.exports = {
  listNotifications,
  getUnreadCount,
  markAsRead,
  markAllAsRead,
  archiveNotification,
  deleteNotification,
  bulkDeleteNotifications,
  createNotification,
  getPreferences,
  updatePreferences,
};