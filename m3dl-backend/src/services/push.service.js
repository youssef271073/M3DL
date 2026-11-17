/**
 * Push Notification Service — Web Push (VAPID) delivery.
 *
 * WHY THIS EXISTS: notifications previously only reached the user while the
 * page/app was open (bell + sound + polling). This service pushes them to the
 * device even when the app is closed, via the Web Push protocol.
 *
 * TOKEN STORAGE: PushToken.token stores the FULL Web Push subscription as a
 * JSON string ({ endpoint, keys:{p256dh, auth}, expirationTime }) with
 * platform='web'. The unique [userId, token] constraint dedupes naturally.
 * FCM tokens (APK) will use platform='android' with the raw token.
 *
 * VAPID KEYS: read from env (VAPID_PUBLIC_KEY / VAPID_PRIVATE_KEY) when
 * present, otherwise from the AppSettings table (key = 'vapid_keys', value =
 * JSON { publicKey, privateKey }). The DB fallback exists because the
 * production env lives on Vercel and keys must reach every instance without
 * redeploying. Keys are cached in-process after first read.
 *
 * DELIVERY CONTRACT: sending NEVER blocks or fails the business flow —
 * notifyUser() callers already treat notification errors as non-fatal. A 404/
 * 410 from the push service means the subscription is dead → row deleted.
 */
const prisma = require('../config/prisma');
const logger = require('../utils/logger');

// web-push@4 is ESM-only: require() throws ERR_REQUIRE_ESM on Vercel's
// runtime and takes the WHOLE API down with it. Load it lazily via dynamic
// import() instead — a failure here then only disables push delivery
// (loadVapidKeys marks 'unavailable'), never the server.
let webpushModule = null;
async function getWebPush() {
  if (!webpushModule) {
    const mod = await import('web-push');
    webpushModule = mod.default || mod;
  }
  return webpushModule;
}

const VAPID_SUBJECT = process.env.VAPID_SUBJECT || 'mailto:support@m3dl.app';
const APP_SETTINGS_KEY = 'vapid_keys';

// 'unset' | 'ready' | 'unavailable' — unavailable when no keys exist yet
// (send becomes a no-op instead of throwing on every notification).
let keyState = 'unset';
let cachedKeys = null;
let vapidConfigured = false;

/**
 * Load VAPID keys (env → AppSettings → unavailable) and configure web-push
 * once. Returns { publicKey, privateKey } or null.
 */
async function loadVapidKeys() {
  if (keyState === 'ready') return cachedKeys;
  if (keyState === 'unavailable') return null;

  try {
    let keys = null;
    if (process.env.VAPID_PUBLIC_KEY && process.env.VAPID_PRIVATE_KEY) {
      keys = {
        publicKey: process.env.VAPID_PUBLIC_KEY,
        privateKey: process.env.VAPID_PRIVATE_KEY,
      };
    } else {
      const row = await prisma.appSettings.findUnique({
        where: { key: APP_SETTINGS_KEY },
        select: { value: true },
      });
      if (row && row.value) {
        const parsed = JSON.parse(row.value);
        if (parsed && parsed.publicKey && parsed.privateKey) keys = parsed;
      }
    }

    if (!keys) {
      keyState = 'unavailable';
      logger.warn('[Push] VAPID keys not configured — push delivery disabled');
      return null;
    }

    const wp = await getWebPush();
    wp.setVapidDetails(VAPID_SUBJECT, keys.publicKey, keys.privateKey);
    cachedKeys = keys;
    keyState = 'ready';
    vapidConfigured = true;
    return keys;
  } catch (err) {
    keyState = 'unavailable';
    logger.error('[Push] Failed to load VAPID keys:', err.message);
    return null;
  }
}

/** Public VAPID key for the browser's applicationServerKey (null if unset). */
async function getPublicKey() {
  const keys = await loadVapidKeys();
  return keys ? keys.publicKey : null;
}

/**
 * Store/refresh a Web Push subscription for a user.
 * @param {string} userId
 * @param {object} subscription - PushSubscription JSON (endpoint + keys)
 * @param {string} [platform='web']
 */
async function registerSubscription(userId, subscription, platform = 'web') {
  if (!userId || !subscription || !subscription.endpoint) {
    throw new Error('userId and subscription.endpoint are required');
  }
  const token = JSON.stringify(subscription);

  const existing = await prisma.pushToken.findFirst({
    where: { userId, token },
    select: { id: true },
  });

  if (existing) {
    await prisma.pushToken.update({
      where: { id: existing.id },
      data: { platform, updatedAt: new Date() },
    });
  } else {
    await prisma.pushToken.create({ data: { userId, token, platform } });
  }
  return true;
}

/** Remove a subscription by its JSON token or raw endpoint string. */
async function unregisterSubscription(userId, tokenOrEndpoint) {
  if (!userId || !tokenOrEndpoint) return 0;
  // Accept both the exact JSON blob and a bare endpoint URL.
  const result = await prisma.pushToken.deleteMany({
    where: { userId, token: { in: [tokenOrEndpoint, JSON.stringify({ endpoint: tokenOrEndpoint })] } },
  });
  if (result.count > 0) return result.count;
  // Fallback: match by endpoint contained in the stored JSON.
  const rows = await prisma.pushToken.findMany({
    where: { userId, token: { contains: tokenOrEndpoint } },
    select: { id: true, token: true },
  });
  const ids = rows.filter((r) => {
    try { return JSON.parse(r.token).endpoint === tokenOrEndpoint; } catch (e) { return false; }
  }).map((r) => r.id);
  if (!ids.length) return 0;
  const del = await prisma.pushToken.deleteMany({ where: { id: { in: ids } } });
  return del.count;
}

/**
 * Send a Web Push message to every stored subscription of one user.
 * Fire-and-forget friendly: never throws.
 *
 * @param {string} userId
 * @param {object} payload { title, body, url, icon, tag, badge }
 * @returns {Promise<{sent:number, failed:number, stale:number}>}
 */
async function sendToUser(userId, payload) {
  const stats = { sent: 0, failed: 0, stale: 0 };
  if (!userId || !payload || !payload.title) return stats;

  try {
    if (!(await loadVapidKeys())) return stats; // keys not configured → silent no-op

    const tokens = await prisma.pushToken.findMany({
      where: { userId },
      select: { id: true, token: true, platform: true },
    });
    if (!tokens.length) return stats;

    const body = JSON.stringify({
      title: payload.title,
      body: payload.body || '',
      url: payload.url || null,
      icon: payload.icon || '/favicon.ico',
      tag: payload.tag || null,
      badge: payload.badge || '/favicon.ico',
    });

    for (const row of tokens) {
      let subscription;
      try {
        subscription = JSON.parse(row.token);
      } catch (e) {
        // Not JSON → legacy/foreign token (e.g. FCM) → can't Web-Push it here.
        continue;
      }
      if (!subscription || !subscription.endpoint || !subscription.keys) continue;

      try {
        await (await getWebPush()).sendNotification(subscription, body, {
          TTL: 24 * 60 * 60, // keep undelivered messages for 24h max
          urgency: 'normal',
        });
        stats.sent++;
      } catch (err) {
        const status = err && err.statusCode;
        if (status === 404 || status === 410) {
          // Subscription expired/revoked by the browser → prune it.
          await prisma.pushToken.deleteMany({ where: { id: row.id } });
          stats.stale++;
          logger.info(`[Push] Pruned stale subscription for user ${userId}`);
        } else {
          stats.failed++;
          logger.warn('[Push] Send failed', {
            userId,
            status: status || 'network',
            error: (err && err.message) || String(err),
          });
        }
      }
    }
  } catch (err) {
    // Delivery must never break the calling business flow.
    logger.error('[Push] sendToUser unexpected error:', err.message);
  }
  return stats;
}

/**
 * Respect the user's global push toggle (NotificationPreference.push).
 * Loads it, then sends. Used by notifyUser().
 */
async function sendToUserIfEnabled(userId, payload) {
  try {
    const pref = await prisma.notificationPreference.findUnique({
      where: { userId },
      select: { push: true },
    });
    if (pref && pref.push === false) return { sent: 0, failed: 0, stale: 0, suppressed: true };
    return await sendToUser(userId, payload);
  } catch (err) {
    logger.error('[Push] sendToUserIfEnabled error:', err.message);
    return { sent: 0, failed: 0, stale: 0 };
  }
}

module.exports = {
  loadVapidKeys,
  getPublicKey,
  registerSubscription,
  unregisterSubscription,
  sendToUser,
  sendToUserIfEnabled,
};
