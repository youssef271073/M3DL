/**
 * معضل Service Worker — Web Push receiver + notification click routing.
 *
 * Registered by js/m3dl-push.js. Scope is the site root (sw.js lives at www/).
 *
 * Push payload shape (produced by push.service.js):
 *   { title, body, url, icon, tag, badge }
 * - `url` is an actionUrl already validated server-side by validateActionUrl
 *   (local page links only) — still re-checked here as defense in depth.
 */

self.addEventListener('install', (event) => {
  // Activate immediately on all open tabs instead of waiting for them to close.
  self.skipWaiting();
});

self.addEventListener('activate', (event) => {
  event.waitUntil(self.clients.claim());
});

/**
 * Only allow same-origin relative page links. Anything else (absolute URLs,
 * javascript:, data:) falls back to the site root — mirrors the server-side
 * validateActionUrl rules for relative paths.
 */
function safeTargetUrl(url) {
  if (typeof url !== 'string' || !url) return './';
  // Reject absolute/protocol-relative/scheme URLs outright.
  if (/^[a-z][a-z0-9+.-]*:/i.test(url) || url.startsWith('//') || url.includes('\\') || url.includes('..') || url.includes('#')) {
    return './';
  }
  if (!/^\/?[A-Za-z0-9_\-./]+\.(html?)(\?[A-Za-z0-9_\-=&.%+]*)?$/.test(url)) {
    return './';
  }
  return url.startsWith('/') ? url.slice(1) : url;
}

self.addEventListener('push', (event) => {
  let data = { title: 'معضل', body: '', url: null };
  try {
    if (event.data) data = Object.assign(data, event.data.json());
  } catch (e) {
    // Non-JSON push (e.g. test ping) — keep defaults.
    if (event.data) data.body = event.data.text();
  }

  const title = data.title || 'معضل';
  const options = {
    body: data.body || '',
    icon: data.icon || 'm3dl-logo.png',
    badge: data.badge || 'svg/bell.png',
    tag: data.tag || 'm3dl-push',
    renotify: true,
    data: { url: safeTargetUrl(data.url) },
    vibrate: [100, 50, 100],
  };

  event.waitUntil(self.registration.showNotification(title, options));
});

self.addEventListener('notificationclick', (event) => {
  event.notification.close();
  const target = (event.notification.data && event.notification.data.url) || './';

  event.waitUntil(clients.matchAll({ type: 'window', includeUncontrolled: true }).then((list) => {
    // Focus an already-open tab of the app instead of opening a new one.
    for (const client of list) {
      if ('focus' in client) return client.focus();
    }
    if (clients.openWindow) return clients.openWindow(target);
    return undefined;
  }));
});

// Allow the page to trigger a test notification locally (no network needed).
self.addEventListener('message', (event) => {
  if (event.data && event.data.type === 'SHOW_TEST') {
    const d = event.data.payload || {};
    self.registration.showNotification(d.title || 'معضل', {
      body: d.body || 'إشعار تجريبي',
      icon: 'm3dl-logo.png',
      data: { url: safeTargetUrl(d.url) },
    });
  }
});
