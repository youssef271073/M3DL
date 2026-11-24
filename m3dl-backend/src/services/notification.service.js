/**
 * Notification Service — Sprint 17.10.1
 * Central service integrating Conversation-based Chat (Sprint 17.7)
 * into the existing per-user Notification model (Sprint 17.9).
 *
 * Responsibilities:
 *  - handleNewChatMessage(): create/group per-user chat notifications
 *  - markChatNotificationsRead(): sync conversation read state → notifications
 *  - Active conversation awareness (in-memory, per-user, no DB/Redis)
 *
 * Design decisions:
 *  - Reuses the existing `Notification` model. No new tables.
 *  - One unread chat notification per conversation per recipient (grouping).
 *  - Respects NotificationPreference.chat.
 *  - Does NOT notify READ_ONLY observers or the sender.
 *  - Notification failures are isolated — they never break chat delivery.
 */

const prisma = require('../config/prisma');
const logger = require('../utils/logger');
const AppError = require('../utils/AppError');
const cacheService = require('../services/cache.service');

const CHAT_CATEGORY = 'chat';
const CHAT_PRIORITY = 'normal'; // Valid value per Notification model comment
const PREVIEW_MAX_LENGTH = 80;

// ============================================================================
// Fix #7 — Payload sanitization (XSS / unsafe-scheme protection)
// ============================================================================

const HTML_TAG_RE = /<[^>]*>/g;
const ALLOWED_ACTION_URL_RE = /^https?:\/\//i; // http(s) only for external URLs
const DANGEROUS_SCHEMES_RE = /^(javascript:|data:|blob:|about:|vbscript:|file:)/i;
const SUPABASE_STORAGE_DOMAIN_RE = /(^|\.)supabase\.co$/i; // *.supabase.co
// Fix (relative-URL hardening): internal deep-link whitelist. These are the ONLY
// relative paths allowed in actionUrl. Any other relative path (admin/api/delete/
// logout), query strings, fragments, or path traversal ("..") is rejected (400).
const ALLOWED_RELATIVE_PATHS = new Set([
  '/dashboard',
  '/workouts',
  '/diet',
  '/chat',
  '/payments',
  '/profile',
  '/settings',
  // Sprint 18 — Freeze + Announcement pages
  '/trainee-freeze.html',
  '/owner-freezes.html',
  '/super-owner-freezes.html',
  '/announcement-inbox.html',
  '/coach-trainees.html',
  // Sprint 19 — M3DL Store pages (trainee Store + Super Owner Store management)
  '/trainee-store.html',
  '/trainee-store-product.html',
  '/trainee-store-checkout.html',
  '/trainee-store-orders.html',
  '/trainee-store-success.html',
  '/super-owner-store.html',
  '/trainee-chat.html',
]);
const PATH_TRAVERSAL_RE = /\.\./;
// Local page deep-links (Fix for silently-dropped notifications): an optional
// leading "/", simple path segments, a final .html/.htm extension, and an
// OPTIONAL query string (e.g. trainee-achievement-details.html?key=first_workout).
// "://", "//host" (protocol-relative), backslashes, "#", and ".." (blocked by
// PATH_TRAVERSAL_RE before this runs) can never match this pattern.
// Query values may contain URL-encoded sequences (%XX) and "+".
const LOCAL_PAGE_URL_RE =
  /^\/?(?:[A-Za-z0-9_.-]+\/)*[A-Za-z0-9_.-]+\.(?:html?)(?:\?[A-Za-z0-9_=&.%+-]*)?$/i;

/**
 * Strip ALL HTML tags from a display name.
 * @param {string|null} name
 * @returns {string} sanitized name (fallback 'M3DL' when empty after stripping)
 */
function sanitizeSenderName(name) {
  if (name === null || name === undefined) return 'M3DL';
  const stripped = String(name).replace(HTML_TAG_RE, '').replace(/\s+/g, ' ').trim();
  return stripped || 'M3DL';
}

/**
 * Validate an actionUrl.
 * - External URLs MUST be http:// or https:// only.
 * - Dangerous schemes (javascript:, data:, blob:, about:, vbscript:, file:)
 *   are rejected → throws 400.
 * - Relative internal deep-links are ALLOWED ONLY when they are:
 *     (a) an exact match of the whitelisted SPA routes (/dashboard, /workouts,
 *         /diet, /chat, /payments, /profile, /settings), or
 *     (b) a local page link: optional "/", simple path segments, ending in
 *         .html/.htm with an optional query string — e.g.
 *         "owner-discounts.html" or "trainee-achievement-details.html?key=x".
 *   Fragments ("#"), path traversal (".."), protocol-relative URLs ("//host"),
 *   backslashes, and non-page paths are rejected → throws 400.
 *   (Before this fix, rule (b) did not exist and every notification whose
 *   actionUrl was not on the exact whitelist — achievements, discount
 *   decisions, subscription decisions, weekly summary — was silently dropped
 *   by the caller's try/catch and never reached the user.)
 * @param {string|null} url
 * @returns {string|null} the validated url
 * @throws {AppError} 400 when the url is not safe
 */
function validateActionUrl(url) {
  if (!url) return null;
  const u = String(url).trim();
  if (!u) return null;

  // Reject any path traversal in all forms (relative or external).
  if (PATH_TRAVERSAL_RE.test(u)) {
    throw new AppError('Invalid actionUrl: path traversal is not allowed', 400, 'INVALID_ACTION_URL');
  }

  if (DANGEROUS_SCHEMES_RE.test(u)) {
    throw new AppError('Invalid actionUrl: unsafe scheme', 400, 'INVALID_ACTION_URL');
  }

  // External URLs must be http/https only.
  if (/^[a-zA-Z][a-zA-Z0-9+.-]*:/.test(u)) {
    if (!ALLOWED_ACTION_URL_RE.test(u)) {
      throw new AppError('Invalid actionUrl: only http(s) URLs are allowed', 400, 'INVALID_ACTION_URL');
    }
    return u;
  }

  // Relative internal deep-link: either an exact whitelisted SPA path (no
  // query/fragment by definition), or a local page link with an optional
  // query string. Fragments are rejected for every relative path.
  if (/#/.test(u)) {
    throw new AppError('Invalid actionUrl: fragments are not allowed', 400, 'INVALID_ACTION_URL');
  }
  if (ALLOWED_RELATIVE_PATHS.has(u)) {
    return u;
  }
  if (LOCAL_PAGE_URL_RE.test(u)) {
    return u;
  }
  throw new AppError('Invalid actionUrl: path is not allowed', 400, 'INVALID_ACTION_URL');
}

/**
 * Validate an avatarUrl.
 * - Must parse as a valid URL.
 * - Must be http/https.
 * - Domain must be Supabase storage (*.supabase.co) per project config.
 * @param {string|null} url
 * @returns {string|null} the validated url
 * @throws {AppError} 400 when the url is not a valid Supabase storage URL
 */
function validateAvatarUrl(url) {
  if (!url) return null;
  const u = String(url).trim();
  if (!u) return null;
  let parsed;
  try {
    parsed = new URL(u);
  } catch (e) {
    throw new AppError('Invalid avatarUrl: not a valid URL', 400, 'INVALID_AVATAR_URL');
  }
  if (!/^https?:$/.test(parsed.protocol)) {
    throw new AppError('Invalid avatarUrl: only http(s) URLs are allowed', 400, 'INVALID_AVATAR_URL');
  }
  if (!SUPABASE_STORAGE_DOMAIN_RE.test(parsed.hostname)) {
    throw new AppError('Invalid avatarUrl: domain must be supabase.co storage', 400, 'INVALID_AVATAR_URL');
  }
  return u;
}

/**
 * Apply all notification sanitizers to a payload. Sanitized values are the ones
 * that get stored in the database (not just filtered on output).
 * @param {object} payload { senderName, actionUrl, avatarUrl }
 * @returns {object} sanitized payload
 * @throws {AppError} 400 when a field fails validation
 */
function sanitizeNotificationPayload({ senderName, actionUrl, avatarUrl } = {}) {
  return {
    senderName: sanitizeSenderName(senderName),
    actionUrl: validateActionUrl(actionUrl),
    avatarUrl: validateAvatarUrl(avatarUrl),
  };
}

/**
 * In-memory map: userId -> conversationId currently being viewed.
 * Populated via socket events `conversation:active` / `conversation:inactive`.
 * Cleaned up on socket disconnect. Frontend UI emission ships in a later phase.
 */
const activeConversations = new Map();

/**
 * Shared Socket.IO instance, injected ONCE by initSocket() at boot.
 *
 * WHY: notifyUser() and the chat helpers accept an explicit `io` argument, but
 * most call sites (17+ across controllers/services) never pass one — and the
 * pure services (freeze, scheduler, weekly-summary, store, ...) have no
 * request object to take `req.io` from anyway. Without this fallback their
 * `notification:new` broadcasts were silently skipped, so the UI only learned
 * about new notifications through polling.
 *
 * Explicit `io` arguments still win (callers that pass req.io keep working);
 * this is the fallback when they don't.
 */
let sharedIo = null;

/**
 * Register the process-wide Socket.IO instance.
 * @param {object|null} io - Socket.IO Server (anything without .to() is ignored)
 */
function setIo(io) {
  sharedIo = io && typeof io.to === 'function' ? io : null;
}

/** @returns {object|null} the shared Socket.IO instance (if any) */
function getIo() {
  return sharedIo;
}

/**
 * Set the conversation a user is actively viewing.
 * @param {string} userId
 * @param {string|null} conversationId - null to clear
 */
function setActiveConversation(userId, conversationId) {
  if (!userId) return;
  if (!conversationId) {
    activeConversations.delete(userId);
    return;
  }
  activeConversations.set(userId, conversationId);
}

/**
 * Get the conversation a user is actively viewing (if any).
 * @param {string} userId
 * @returns {string|null}
 */
function getActiveConversation(userId) {
  return activeConversations.get(userId) || null;
}

/**
 * Clear active conversation tracking for a user (called on socket disconnect).
 * @param {string} userId
 */
function clearActiveConversation(userId) {
  if (userId) activeConversations.delete(userId);
}

/**
 * Safely parse the `metadata` JSON string on a Notification record.
 * @param {string|null} raw
 * @returns {object}
 */
function safeParseMetadata(raw) {
  if (!raw) return {};
  try {
    const parsed = JSON.parse(raw);
    return parsed && typeof parsed === 'object' ? parsed : {};
  } catch (err) {
    // Malformed metadata must never break notification logic.
    logger.warn('[NotificationService] Invalid metadata JSON, treating as empty', {
      error: err.message,
    });
    return {};
  }
}

/**
 * Safely truncate a message preview to a readable length.
 * @param {string} text
 * @returns {string}
 */
function truncatePreview(text) {
  if (!text) return '';
  const t = String(text);
  return t.length > PREVIEW_MAX_LENGTH
    ? t.slice(0, PREVIEW_MAX_LENGTH) + '…'
    : t;
}

/**
 * Build an actionUrl that can open the correct conversation later.
 * The frontend will use this in a follow-up UI phase; the URL shape is
 * intentionally forward-compatible with the existing owner-chat page.
 * @param {string} conversationId
 * @returns {string}
 */
function buildActionUrl(conversationId) {
  return `owner-chat.html?conv=${encodeURIComponent(conversationId)}`;
}

/**
 * Determine whether a new chat notification should be created for a recipient.
 * Returns false when:
 *  - recipient is the sender
 *  - recipient preference.chat is disabled
 *  - recipient is currently viewing this conversation (already sees messages live)
 *  - recipient is a READ_ONLY observer (not an actual recipient)
 *
 * @param {string} recipientId
 * @param {string} senderId
 * @param {string} conversationId
 * @param {string} permission
 * @returns {Promise<boolean>}
 */
async function shouldNotifyRecipient(recipientId, senderId, conversationId, permission) {
  if (!recipientId || recipientId === senderId) return false;
  if (permission === 'READ_ONLY') return false;

  // Respect user's chat notification preference (default: enabled).
  try {
    const pref = await prisma.notificationPreference.findUnique({
      where: { userId: recipientId },
      select: { chat: true },
    });
    // If no preference row exists, default to enabled (schema default).
    if (pref && pref.chat === false) return false;
  } catch (err) {
    // Preference lookup failure must never block delivery; default to notify.
    logger.warn('[NotificationService] Preference lookup failed for recipient', {
      recipientId,
      error: err.message,
    });
  }

  // If the recipient is actively viewing this conversation, skip notification.
  if (getActiveConversation(recipientId) === conversationId) {
    return false;
  }

  return true;
}

/**
 * Idempotency protection:
 * The current `Notification` model has NO event/reference/idempotency field.
 * We therefore derive a stable fingerprint from the payload
 * (sender + conversation + latest message text + timestamp bucket).
 *
 * This is a best-effort guard against duplicate processing of the same
 * chat event (e.g., retries / double socket emissions). It is NOT a
 * database-level hard guarantee — a proper unique idempotency column
 * should be added in a schema-safe future migration.
 *
 * @param {object} msg
 * @returns {string}
 */
function deriveEventFingerprint(msg) {
  const t = msg.createdAt ? new Date(msg.createdAt).getTime() : Date.now();
  // Bucket to ~2s to survive slight timestamp jitter on retries.
  const bucket = Math.floor(t / 2000);
  return `chat:${msg.conversationId}:${msg.senderId}:${bucket}`;
}

// Recently seen fingerprints (LRU-ish, capped to avoid unbounded memory growth).
const recentEventFingerprints = new Map();
const MAX_FINGERPRINTS = 5000;

/**
 * Check + record an event fingerprint. Returns true if already seen (duplicate).
 * @param {string} fingerprint
 * @returns {boolean}
 */
function isDuplicateEvent(fingerprint) {
  if (!fingerprint) return false;
  if (recentEventFingerprints.has(fingerprint)) return true;
  recentEventFingerprints.set(fingerprint, Date.now());
  if (recentEventFingerprints.size > MAX_FINGERPRINTS) {
    // Drop oldest entry to keep the map bounded.
    const oldestKey = recentEventFingerprints.keys().next().value;
    recentEventFingerprints.delete(oldestKey);
  }
  return false;
}

/**
 * Core entry point — handle a newly created conversation chat message.
 *
 * Grouping: one unread chat notification per conversation per recipient.
 *  - If an unread chat notification already exists for the same
 *    (user, category='chat', conversationId) → UPDATE it:
 *      latest preview, latest sender info, count++, timestamp refresh.
 *  - Otherwise → CREATE a new Notification with count=1.
 *
 * @param {object} chatMessage - the created ChatMessage (includes sender)
 * @param {object} conversation - conversation record with participants
 * @param {object} io - Socket.IO instance (may be undefined)
 * @returns {Promise<object|undefined>} the created/updated notification(s)
 */
async function handleNewChatMessage(chatMessage, conversation, io) {
  // Fall back to the process-wide instance when the caller didn't pass one.
  io = io || sharedIo;
  const messageId = chatMessage?.id;
  const conversationId = chatMessage?.conversationId || conversation?.id;
  const senderId = chatMessage?.senderId;

  if (!messageId || !conversationId || !senderId) {
    logger.warn('[NotificationService] handleNewChatMessage skipped: missing required fields', {
      messageId,
      conversationId,
      senderId,
    });
    return undefined;
  }

  // Best-effort idempotency guard for duplicate chat events.
  const fingerprint = deriveEventFingerprint(chatMessage);
  if (isDuplicateEvent(fingerprint)) {
    logger.debug('[NotificationService] Duplicate chat event skipped', { messageId, conversationId });
    return undefined;
  }

  const preview = truncatePreview(chatMessage.message);

  // Resolve sender display info (name + avatar).
  let senderName = 'M3DL';
  let senderAvatar = null;
  if (chatMessage.sender?.name) {
    senderName = chatMessage.sender.name;
  } else {
    try {
      const sender = await prisma.user.findUnique({
        where: { id: senderId },
        select: { id: true, name: true, avatarUrl: true },
      });
      if (sender) {
        senderName = sender.name || 'M3DL';
        senderAvatar = sender.avatarUrl || null;
      }
    } catch (err) {
      logger.warn('[NotificationService] Failed to resolve sender info', {
        senderId,
        error: err.message,
      });
    }
  }

  // Gather participants from the conversation record if provided,
  // otherwise load them from the DB.
  let participants = conversation?.participants;
  if (!Array.isArray(participants) || participants.length === 0) {
    try {
      const conv = await prisma.conversation.findUnique({
        where: { id: conversationId },
        include: { participants: { select: { userId: true, permission: true } } },
      });
      participants = conv?.participants || [];
    } catch (err) {
      logger.warn('[NotificationService] Failed to load conversation participants', {
        conversationId,
        error: err.message,
      });
      participants = [];
    }
  }

  const results = [];
  for (const p of participants || []) {
    const recipientId = p.userId;
    const permission = p.permission || 'READ';

    // Skip READ_ONLY observers, the sender, and preference/viewing-based skips.
    if (!(await shouldNotifyRecipient(recipientId, senderId, conversationId, permission))) {
      continue;
    }

    try {
      const notification = await upsertChatNotification({
        recipientId,
        conversationId,
        senderId,
        senderName,
        senderAvatar,
        preview,
      });

      results.push(notification);

      // Phase 5 — a chat notification create/update changed the recipient's
      // Notification Center list order + unread count. Invalidate centrally
      // AFTER the DB write (never throws — chat delivery stays unaffected).
      await invalidateRecipientNotificationCaches([recipientId]);

      // Real-time delivery to the recipient's personal userId socket room.
      if (io && typeof io.to === 'function') {
        io.to(recipientId).emit('notification:new', notification);
      }
    } catch (err) {
      // Error isolation: a notification failure must never affect chat delivery.
      logger.error('[NotificationService] Failed to create/update chat notification', {
        recipientId,
        conversationId,
        messageId,
        error: err.message,
      });
    }
  }

  return results.length > 0 ? results : undefined;
}

/**
 * Create or group-update a chat notification for a single recipient.
 * @param {object} params
 * @returns {Promise<object>} the created/updated Notification
 */
async function upsertChatNotification({ recipientId, conversationId, senderId, senderName, senderAvatar, preview }) {
  // Fix #7: sanitize sender display info before it is stored.
  const cleanName = sanitizeSenderName(senderName);
  const cleanAvatar = validateAvatarUrl(senderAvatar);

  // Find an existing UNREAD chat notification for this conversation.
  // We search for unread only: once a user reads a conversation's
  // notification, the next incoming message starts a fresh grouped notification.
  const existingNotifs = await prisma.notification.findMany({
    where: {
      userId: recipientId,
      category: CHAT_CATEGORY,
      isRead: false,
      isArchived: false,
    },
    orderBy: { createdAt: 'desc' },
    take: 20,
  });

  const existing = existingNotifs.find((n) => {
    const meta = safeParseMetadata(n.metadata);
    return meta.conversationId === conversationId;
  });

  if (existing) {
    const meta = safeParseMetadata(existing.metadata);
    const count = Number.isFinite(Number(meta.count)) ? Number(meta.count) + 1 : 2;
    const updatedMeta = {
      conversationId,
      senderId,
      senderName: cleanName,
      senderAvatar: cleanAvatar || null,
      preview,
      count,
    };

    return prisma.notification.update({
      where: { id: existing.id },
      data: {
        title: cleanName || 'رسالة جديدة',
        message: preview,
        metadata: JSON.stringify(updatedMeta),
        updatedAt: new Date(),
        // Keep isRead=false (unread group).
        isRead: false,
      },
    });
  }

  // No existing unread chat notification → create a new grouped one.
  const meta = {
    conversationId,
    senderId,
    senderName: cleanName,
    senderAvatar: cleanAvatar || null,
    preview,
    count: 1,
  };

  return prisma.notification.create({
    data: {
      userId: recipientId,
      title: cleanName || 'رسالة جديدة',
      message: preview,
      category: CHAT_CATEGORY,
      priority: CHAT_PRIORITY,
      actionUrl: buildActionUrl(conversationId),
      metadata: JSON.stringify(meta),
      isRead: false,
    },
  });
}

/**
 * Phase 5 — invalidate the Notification Center caches (list + unread count) of
 * one or more recipients. Central hop used by chat notification writes so the
 * exact same keys as notifyUser() are used. Never throws — a cache failure must
 * never break chat delivery.
 * @param {string[]} userIds
 */
async function invalidateRecipientNotificationCaches(userIds) {
  const uniqueIds = [...new Set((userIds || []).filter(Boolean))];
  await Promise.all(
    uniqueIds.map(async (userId) => {
      try {
        await cacheService.invalidateNotificationCache(userId);
      } catch (err) {
        logger.warn(
          '[NotificationService] chat notification cache invalidation failed',
          { userId, error: err.message },
        );
      }
    }),
  );
}

/**
 * Generic per-user notification creation.
 * Central entry point for business events that should become a Notification.
 *
 * Respects the user's NotificationPreference for the given category.
 * Emits `notification:new` to the user's personal socket room.
 *
 * @param {object} params
 * @param {string} params.userId - recipient user id
 * @param {string} params.title - notification title
 * @param {string} params.message - notification body
 * @param {string} [params.category='system'] - one of the valid categories
 * @param {string} [params.priority='normal'] - low | normal | high | urgent
 * @param {string} [params.actionUrl] - deep link
 * @param {object} [params.metadata] - arbitrary JSON-serializable metadata
 * @param {object} [params.io] - Socket.IO instance (may be undefined)
 * @returns {Promise<object|null>} the created Notification, or null if suppressed
 */
async function notifyUser({ userId, title, message, category = 'system', priority = 'normal', actionUrl, metadata, io }) {
  // Fall back to the process-wide instance when the caller didn't pass one —
  // most call sites don't, and pure services have no req.io to give.
  io = io || sharedIo;
  if (!userId || !title || !message) {
    logger.warn('[NotificationService] notifyUser skipped: missing required fields', { userId, title, message });
    return null;
  }

  // Fix #7: sanitize before persisting — strip HTML from title, validate
  // actionUrl + avatarUrl. An invalid value raises 400 (never stored raw).
  const cleanTitle = sanitizeSenderName(title);
  const cleanActionUrl = validateActionUrl(actionUrl);

  // Respect the user's preference for this category (default: enabled).
  // Map the notification category to the NotificationPreference field name
  // (e.g. category "memberships" → pref field "membership"). Categories
  // without a dedicated field are always delivered.
  try {
    const CATEGORY_TO_PREF_FIELD = {
      payments: 'payments',
      memberships: 'membership',
      chat: 'chat',
      broadcasts: 'broadcast',
      security: 'security',
    };
    const prefField = CATEGORY_TO_PREF_FIELD[category];
    if (prefField) {
      const pref = await prisma.notificationPreference.findUnique({
        where: { userId },
        select: { [prefField]: true },
      });
      if (pref && pref[prefField] === false) return null;
    }
  } catch (err) {
    // Preference lookup failure must never block delivery; default to notify.
    logger.warn('[NotificationService] Preference lookup failed for notifyUser', {
      userId,
      category,
      error: err.message,
    });
  }

  const notification = await prisma.notification.create({
    data: {
      userId,
      title: cleanTitle,
      message,
      category,
      priority,
      actionUrl: cleanActionUrl || null,
      metadata: metadata ? JSON.stringify(metadata) : null,
    },
  });

  // Phase 3 — centrally invalidate the recipient's notification list + unread
  // caches AFTER the successful DB commit (fire-and-forget; a cache failure or
  // miss must never break delivery). Then the Socket.IO event is emitted.
  try {
    await cacheService.invalidateNotificationCache(userId);
  } catch (cacheErr) {
    logger.warn('[NotificationService] cache invalidation failed in notifyUser', {
      userId,
      error: cacheErr.message,
    });
  }

  // Real-time delivery to the recipient's personal userId socket room.
  if (io && typeof io.to === 'function') {
    io.to(userId).emit('notification:new', notification);
  }

  // Web Push delivery (app closed / page in background). Awaited on purpose:
  // this runs on Vercel serverless where a fire-and-forget after the response
  // can be frozen before FCM is reached. sendToUserIfEnabled never throws and
  // respects NotificationPreference.push, so a push failure only logs.
  try {
    const pushService = require('./push.service');
    await pushService.sendToUserIfEnabled(userId, {
      title: cleanTitle,
      body: message,
      url: cleanActionUrl || null,
      tag: category,
    });
  } catch (pushErr) {
    logger.warn('[NotificationService] push delivery failed', {
      userId,
      error: pushErr.message,
    });
  }

  return notification;
}

/**
 * Mark all unread chat notifications for a conversation as read.
 * Used when a user opens/reads a conversation.
 *
 * @param {string} conversationId
 * @param {string} userId
 * @param {object} io - Socket.IO instance (may be undefined)
 * @returns {Promise<number>} number of notifications updated
 */
async function markChatNotificationsRead(conversationId, userId, io) {
  // Fall back to the process-wide instance when the caller didn't pass one.
  io = io || sharedIo;
  if (!conversationId || !userId) return 0;

  // Load matching unread chat notifications for this conversation.
  const notifs = await prisma.notification.findMany({
    where: {
      userId,
      category: CHAT_CATEGORY,
      isRead: false,
    },
    select: { id: true, metadata: true },
  });

  const matching = notifs.filter((n) => {
    const meta = safeParseMetadata(n.metadata);
    return meta.conversationId === conversationId;
  });

  if (matching.length === 0) return 0;

  const ids = matching.map((n) => n.id);

  const result = await prisma.notification.updateMany({
    where: { id: { in: ids }, isRead: false },
    data: { isRead: true },
  });

  // Phase 3 — read state changed → recipient list + unread count are stale.
  try {
    await cacheService.invalidateNotificationCache(userId);
  } catch (cacheErr) {
    logger.warn('[NotificationService] cache invalidation failed in markChatNotificationsRead', {
      userId,
      error: cacheErr.message,
    });
  }

  // Emit read state to the user's personal socket room.
  if (io && typeof io.to === 'function' && result.count > 0) {
    ids.forEach((id) => {
      io.to(userId).emit('notification:read', { id, isRead: true });
    });
  }

  return result.count;
}

module.exports = {
  handleNewChatMessage,
  markChatNotificationsRead,
  notifyUser,
  invalidateRecipientNotificationCaches,
  setActiveConversation,
  getActiveConversation,
  clearActiveConversation,
  // Process-wide Socket.IO instance (see setIo docs) — wired by initSocket().
  setIo,
  getIo,
  // Fix #7: exported for tests / advanced reuse.
  sanitizeSenderName,
  validateActionUrl,
  validateAvatarUrl,
  sanitizeNotificationPayload,
  // Exposed for tests / advanced debugging.
  _internal: {
    safeParseMetadata,
    truncatePreview,
    deriveEventFingerprint,
    isDuplicateEvent,
  },
};
