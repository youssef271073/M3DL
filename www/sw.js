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


/* ==========================================================================
   OFFLINE SUPPORT (v1) - selective: important pages + all css/js assets.
   - Non-GET and cross-origin requests are never touched (push/realtime pass).
   - /socket.io/* is always network-only.
   - /api GET  -> network first; on failure a PER-USER stale copy is served
                  (bucket derived from the request's Authorization JWT), so a
                  logged-in user never sees another account's data offline.
   - navigations -> network first -> cached page -> offline fallback.
   - css/js/img   -> stale-while-revalidate (fresh on 2nd view after deploy).
   Cache names are versioned; activate() drops every older generation.
   ========================================================================== */
(function () {
  'use strict';

  var VERSION = 'v1';
  var STATIC_CACHE = 'm3dl-static-' + VERSION;
  var PAGE_CACHE = 'm3dl-pages-' + VERSION;
  var API_PREFIX = 'm3dl-api-' + VERSION + ':';

  var OFFLINE_PAGES = [
  'index.html',
  'onboarding.html',
  'login-trainee.html',
  'login-coach.html',
  'login-owner.html',
  'trainee-home.html',
  'trainee-workout.html',
  'trainee-progress.html',
  'my-profile.html',
  'coach-home.html',
  'coach-trainees.html',
  'owner-home.html'
];
  var PRECACHE = [
  'coach.css',
  'owner-dashboard.css',
  'store.css',
  'style.css',
  'trainee-progress-unified.css',
  'trainee-style.css',
  'trainee-workout-enhanced.css',
  'css/auth-pages.css',
  'css/avatar-upload.css',
  'css/avatar.css',
  'css/coach-browse.css',
  'css/coach-profile.css',
  'css/coach-request-history.css',
  'css/coach-reviews.css',
  'css/components.css',
  'css/dark-icons.css',
  'css/forms.css',
  'css/leaderboard.css',
  'css/navigation.css',
  'css/notification-center.css',
  'css/owner-approvals.css',
  'css/owner-chat.css',
  'css/owner-equipment.css',
  'css/owner-financial.css',
  'css/owner-logo.css',
  'css/owner-muscles.css',
  'css/owner-payments.css',
  'css/owner-refunds.css',
  'css/owner-settings.css',
  'css/terms-agreement.css',
  'css/theme.css',
  'css/trainee-pending-request.css',
  'css/volunteer-coaches.css',
  'js/api-cache.js',
  'js/api-config.js',
  'js/dashboard-bindings.js',
  'js/financial-charts.js',
  'js/frontend-monitor.js',
  'js/m3dl-achievements.js',
  'js/m3dl-api.js',
  'js/m3dl-avatar.js',
  'js/m3dl-certificate-upload.js',
  'js/m3dl-chat-utils.js',
  'js/m3dl-chat.js',
  'js/m3dl-exercise-visual.js',
  'js/m3dl-oauth.js',
  'js/m3dl-owner-chat.js',
  'js/m3dl-password-toggle.js',
  'js/m3dl-push.js',
  'js/m3dl-reminder.js',
  'js/m3dl-settings.js',
  'js/m3dl-system-chat.js',
  'js/m3dl-tips.js',
  'js/meal-check.js',
  'js/navigation.js',
  'js/notification-sound.js',
  'js/owner-financial-api.js',
  'js/owner-financial.js',
  'js/owner-trainees.js',
  'js/role-pricing.js',
  'js/store.js',
  'js/super-owner-subscriptions.js',
  'js/super-owner-trainees.js',
  'js/super-owner-users.js',
  'js/terms-agreement.js',
  'js/theme-early.js',
  'js/trainee-diet.js',
  'js/trainee-progress.js',
  'js/workout-session-engine.js',
  'm3dl-logo.png'
];

  var OFFLINE_HTML = '<!DOCTYPE html><html lang="ar" dir="rtl"><head><meta charset="utf-8">' +
    '<meta name="viewport" content="width=device-width,initial-scale=1"><title>معضل - بدون إنترنت</title>' +
    '<style>body{margin:0;min-height:100vh;display:flex;align-items:center;justify-content:center;' +
    'background:#0F1115;color:#e6edf9;font-family:-apple-system,Segoe UI,Roboto,Tahoma,sans-serif;text-align:center}' +
    '.c{padding:28px;max-width:340px}.b{display:inline-block;background:#1C2230;border:1px solid rgba(255,255,255,.14);' +
    'border-radius:999px;padding:6px 16px;font-size:13px;font-weight:700;color:#c7d7ff;margin-bottom:16px}' +
    'h1{font-size:1.3rem;margin:0 0 8px}p{color:#94a3b8;font-size:.92rem;line-height:1.7;margin:0 0 18px}' +
    'button{border:none;border-radius:14px;background:#c8f560;color:#0c111c;font-weight:800;font-family:inherit;' +
    'font-size:1rem;padding:12px 30px;cursor:pointer}</style></head><body><div class="c">' +
    '<span class="b">\u{1F4F6} مفيش إنترنت</span>' +
    '<h1>اتقطع الاتصال</h1>' +
    '<p>الصفحات المحفوظة بتفضل شغالة من غير نت — ارجع لما النت يرجع.</p>' +
    '<button onclick="location.reload()">حاول تاني</button>' +
    '</div></body></html>';

  function precacheAll() {
    return caches.open(STATIC_CACHE).then(function (cache) {
      // Per-file adds: one missing file must not fail the whole install.
      return Promise.all(
        PRECACHE.map(function (u) { return cache.add(u).catch(function () {}); })
      );
    }).then(function () {
      return caches.open(PAGE_CACHE);
    }).then(function (pageCache) {
      return Promise.all(
        OFFLINE_PAGES.map(function (u) { return pageCache.add(u).catch(function () {}); })
      );
    });
  }

  /** Per-user API bucket: decode the JWT carried by the request (SW cannot
   *  read localStorage, but every /api request already carries the token). */
  function apiCacheName(req) {
    var uid = 'anon';
    try {
      var auth = req.headers.get('Authorization') || '';
      var m = auth.match(/^Bearer\s+(.+)$/);
      if (m) {
        var payload = JSON.parse(atob(m[1].split('.')[1].replace(/-/g, '+').replace(/_/g, '/')));
        uid = payload.sub || payload.user_id || payload.id || 'anon';
      }
    } catch (e) { uid = 'anon'; }
    return API_PREFIX + uid;
  }

  async function networkFirstApi(req) {
    try {
      var res = await fetch(req);
      if (res && res.ok) {
        try {
          var cache = await caches.open(apiCacheName(req));
          await cache.put(req, res.clone());
        } catch (e) { /* storage full etc. - never break the response */ }
      }
      return res;
    } catch (err) {
      try {
        var cached = await caches.match(req, { cacheName: apiCacheName(req) });
        if (cached) return cached;
      } catch (e) {}
      return new Response(
        JSON.stringify({ success: false, message: '\u0645\u0641\u064a\u0634 \u0625\u0646\u062a\u0631\u0646\u062a', code: 'OFFLINE' }),
        { status: 503, headers: { 'Content-Type': 'application/json; charset=utf-8' } }
      );
    }
  }

  async function networkFirstPage(req) {
    try {
      var res = await fetch(req);
      if (res && res.ok) {
        try {
          var cache = await caches.open(PAGE_CACHE);
          await cache.put(req, res.clone());
        } catch (e) {}
      }
      return res;
    } catch (err) {
      var cached = await caches.match(req, { cacheName: PAGE_CACHE });
      if (cached) return cached;
      cached = await caches.match(req, { cacheName: STATIC_CACHE });
      if (cached) return cached;
      return new Response(OFFLINE_HTML, {
        status: 503,
        headers: { 'Content-Type': 'text/html; charset=utf-8' },
      });
    }
  }

  async function staleWhileRevalidate(req) {
    var cache = await caches.open(STATIC_CACHE);
    var cached = await cache.match(req);
    var network = fetch(req)
      .then(function (res) {
        if (res && res.ok) cache.put(req, res.clone());
        return res;
      })
      .catch(function () { return null; });
    if (cached) return cached;
    var res = await network;
    if (res) return res;
    return new Response('', { status: 504, statusText: 'Offline' });
  }

  self.addEventListener('install', function (event) {
    event.waitUntil(precacheAll());
  });

  self.addEventListener('activate', function (event) {
    event.waitUntil(
      caches.keys().then(function (keys) {
        return Promise.all(
          keys.map(function (key) {
            var current =
              key === STATIC_CACHE ||
              key === PAGE_CACHE ||
              key.indexOf(API_PREFIX) === 0;
            return current ? null : caches.delete(key);
          })
        );
      })
    );
  });

  self.addEventListener('fetch', function (event) {
    var req = event.request;
    if (req.method !== 'GET') return; // mutations always hit the network
    var url;
    try { url = new URL(req.url); } catch (e) { return; }
    // /api/ is intercepted on ANY origin: same-origin on the hosted web, but
    // inside the APK the WebView origin is localhost while API_BASE points at
    // m3dl.vercel.app - without this the offline API fallback never engages.
    if (url.pathname.indexOf('/api/') === 0) {
      event.respondWith(networkFirstApi(req));
      return;
    }
    if (url.origin !== self.location.origin) return; // external (CDN etc.)
    if (url.pathname.indexOf('/socket.io/') === 0) return; // realtime: live only
    if (req.mode === 'navigate') {
      event.respondWith(networkFirstPage(req));
      return;
    }
    event.respondWith(staleWhileRevalidate(req));
  });
})();
