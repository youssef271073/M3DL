/**
 * Global API configuration for معضل frontend.
 * Load via <script src="js/api-config.js"></script> before page scripts.
 */
const IS_NATIVE = typeof window !== 'undefined' && !!(
  window.Capacitor && typeof window.Capacitor.isNativePlatform === 'function'
  && window.Capacitor.isNativePlatform()
);
const IS_PROD = IS_NATIVE || (typeof window !== 'undefined' && window.location.hostname !== 'localhost' && window.location.hostname !== '127.0.0.1');
// Production API base — same-origin by default (Vercel: /api/* routes to the
// serverless backend via vercel.json). Override via window.__M3DL_API_BASE__
// (inject an inline <script> before this file) when the API lives on its own
// domain, e.g. window.__M3DL_API_BASE__ = 'https://api.m3dl.app'.
// Inside the Android/iOS app the WebView origin is https://localhost, so the
// hosted production origin is used explicitly (HTTPS, no plaintext fallback).
const PROD_API = (typeof window !== 'undefined' && window.__M3DL_API_BASE__)
  || (IS_NATIVE ? 'https://m3dl.vercel.app' : '');
const API_BASE = IS_PROD ? PROD_API + '/api' : "http://localhost:5000/api";
const SOCKET_BASE = IS_PROD
  ? (PROD_API || (typeof window !== 'undefined' ? window.location.origin : ''))
  : "http://localhost:5000";

if (typeof window !== "undefined") {
  window.API_BASE = API_BASE;
  window.SOCKET_BASE = SOCKET_BASE;
  // Social sign-in + Capacitor glue (back button, deep link, token refresh)
  // is loaded once from here so every page gets it without duplicate tags.
  if (typeof document !== 'undefined' && !document.querySelector('script[data-m3dl-oauth-script]')) {
    var __m3dlOauth = document.createElement('script');
    __m3dlOauth.src = 'js/m3dl-oauth.js';
    __m3dlOauth.defer = true;
    __m3dlOauth.setAttribute('data-m3dl-oauth-script', '');
    (document.head || document.documentElement).appendChild(__m3dlOauth);
  }

  // Web Push client (subscribe/unsubscribe) — loaded once for every page, same
  // pattern as the OAuth glue above. It is inert unless the browser supports
  // Push and the user has granted notification permission.
  if (typeof document !== 'undefined' && !document.querySelector('script[data-m3dl-push-script]')) {
    var __m3dlPush = document.createElement('script');
    __m3dlPush.src = 'js/m3dl-push.js';
    __m3dlPush.defer = true;
    __m3dlPush.setAttribute('data-m3dl-push-script', '');
    (document.head || document.documentElement).appendChild(__m3dlPush);
  }

  // PWA manifest (installability + Android web-push requirement). Injected so
  // all 110 pages get it without per-file edits.
  if (typeof document !== 'undefined' && !document.querySelector('link[rel="manifest"]')) {
    var __m3dlManifest = document.createElement('link');
    __m3dlManifest.rel = 'manifest';
    __m3dlManifest.href = 'manifest.json';
    (document.head || document.documentElement).appendChild(__m3dlManifest);
  }

  // Onboarding completion is stored per user AND per role (plus the legacy
  // device-level key so older screens keep behaving correctly).
  var __obUsersKey = 'm3dl_onboarding_role_done_users';
  window.m3dlCurrentUserId = function () {
    try {
      var u = JSON.parse(localStorage.getItem('user') || localStorage.getItem('m3dl_user') || 'null');
      return u && u.id ? String(u.id) : '';
    } catch (e) { return ''; }
  };
  window.m3dlOnboardingSeen = function (role) {
    // The role slideshow is no longer part of the login or signup flow.
    // Keep the helper for older screens and preserve the separate intro.
    return !!role;
  };
  window.m3dlOnboardingMark = function (role) {
    if (!role) return;
    var scalar = 'm3dl_onboarding_role_done_' + role;
    var uid = window.m3dlCurrentUserId();
    try { localStorage.setItem(scalar, '1'); } catch (e) { /* ignore */ }
    if (uid) {
      try {
        var map = JSON.parse(localStorage.getItem(__obUsersKey) || '{}');
        map[uid] = map[uid] || {};
        map[uid][role] = 1;
        localStorage.setItem(__obUsersKey, JSON.stringify(map));
      } catch (e) { /* ignore */ }
    }
  };
  window.m3dlIntroSeen = function () {
    try { return !!localStorage.getItem('m3dl_onboarding_intro_done'); } catch (e) { return false; }
  };
  window.m3dlIntroMark = function () {
    try { localStorage.setItem('m3dl_onboarding_intro_done', '1'); } catch (e) { /* ignore */ }
  };
}

// ============================================================
// FIRST-OPEN GIFT POPUP (accounts created by the super owner)
// Checked once per session on a home page: /auth/me carries a welcomeGift
// only while the popup is undismissed; dismissing POSTs /auth/welcome-seen
// (server deletes the AppSettings row so it never shows again).
// ============================================================
if (typeof document !== 'undefined') {
  document.addEventListener('DOMContentLoaded', function () {
    try {
      var page = (document.body && document.body.getAttribute('data-m3dl-page')) || '';
      if (!/-home$/.test(page)) return;
      var token = localStorage.getItem('token') || localStorage.getItem('m3dl_access_token');
      if (!token) return;
      if (sessionStorage.getItem('m3dl_gift_checked')) return;
      sessionStorage.setItem('m3dl_gift_checked', '1');

      fetch(API_BASE + '/auth/me', {
        headers: { Accept: 'application/json', Authorization: 'Bearer ' + token },
      })
        .then(function (r) { return r.json(); })
        .then(function (body) {
          var data = body && body.data;
          if (data && data.welcomeGift) window.m3dlShowGiftPopup(data.welcomeGift, data.user && data.user.name);
        })
        .catch(function () { /* ignore - popup is best-effort */ });
    } catch (e) { /* ignore */ }
  });
}

window.m3dlShowGiftPopup = function (gift, userName) {
  if (!gift || document.getElementById('m3dlGiftOverlay')) return;
  function esc(s) {
    return String(s == null ? '' : s)
      .replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;').replace(/'/g, '&#39;');
  }
  var lines = '';
  if (gift.createdByName) lines += '<p class="m3dl-gift-sub">' + esc(gift.createdByName) + ' أنشأ هذا الحساب لك.</p>';
  var plan = [];
  if (gift.planName) plan.push('باقتك: <b>' + esc(gift.planName) + '</b>');
  if (gift.durationDays) plan.push('المدة: <b>' + esc(gift.durationDays) + ' يومًا</b>');
  if (plan.length) lines += '<p class="m3dl-gift-plan">' + plan.join(' — ') + '</p>';
  if (gift.coachName) lines += '<p class="m3dl-gift-line">كوتشك: <b>' + esc(gift.coachName) + '</b></p>';
  if (gift.price != null) lines += '<p class="m3dl-gift-line">سعرك الخاص: <b>' + esc(gift.price) + ' جنيهًا</b></p>';

  var overlay = document.createElement('div');
  overlay.id = 'm3dlGiftOverlay';
  overlay.innerHTML =
    '<style>' +
    '#m3dlGiftOverlay{position:fixed;inset:0;z-index:99999;background:rgba(4,8,16,.78);display:flex;align-items:center;justify-content:center;padding:20px;backdrop-filter:blur(3px);}' +
    '#m3dlGiftCard{background:linear-gradient(160deg,#141b2b,#0f1420);border:1px solid rgba(120,160,255,.22);border-radius:20px;max-width:380px;width:100%;padding:26px 22px;text-align:center;box-shadow:0 24px 60px rgba(0,0,0,.55);font-family:inherit;}' +
    '#m3dlGiftCard .m3dl-gift-badge{display:inline-block;background:rgba(148,180,255,.14);border:1px solid rgba(148,180,255,.3);color:#c7d7ff;border-radius:999px;padding:5px 14px;font-size:.78rem;font-weight:700;margin-bottom:14px;}' +
    '#m3dlGiftCard h3{margin:0 0 8px;font-size:1.35rem;color:#fff;}' +
    '#m3dlGiftCard .m3dl-gift-sub{margin:0 0 14px;color:#aebdd8;font-size:.95rem;line-height:1.7;}' +
    '#m3dlGiftCard .m3dl-gift-plan,#m3dlGiftCard .m3dl-gift-line{margin:8px 0;color:#e6edf9;font-size:.95rem;line-height:1.7;}' +
    '#m3dlGiftCard .m3dl-gift-plan b,#m3dlGiftCard .m3dl-gift-line b{color:#c8f560;}' +
    '#m3dlGiftBtn{margin-top:18px;width:100%;border:none;border-radius:14px;background:#c8f560;color:#0c111c;font-family:inherit;font-weight:800;font-size:1rem;padding:13px;cursor:pointer;}' +
    '#m3dlGiftBtn:active{transform:scale(.98);}' +
    '</style>' +
    '<div id="m3dlGiftCard" role="dialog" aria-modal="true">' +
      '<span class="m3dl-gift-badge">حسابك جاهز 🎉</span>' +
      '<h3>مرحبًا ' + esc(userName || '') + ' 👋</h3>' +
      lines +
      '<button id="m3dlGiftBtn" type="button">ابدأ الآن</button>' +
    '</div>';
  document.body.appendChild(overlay);

  document.getElementById('m3dlGiftBtn').addEventListener('click', function () {
    var t = localStorage.getItem('token') || localStorage.getItem('m3dl_access_token');
    // Best-effort: even if this fails the popup is gone for this session;
    // the server row is cleaned on the next /auth/me if the POST failed.
    try {
      fetch(API_BASE + '/auth/welcome-seen', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Authorization: 'Bearer ' + t },
        body: '{}',
      }).catch(function () {});
    } catch (e) { /* ignore */ }
    overlay.remove();
  });
};

if (typeof module !== "undefined" && module.exports) {
  module.exports = { API_BASE, SOCKET_BASE };
}

// ============================================================
// OFFLINE MODE - register the service worker for EVERYONE.
// Push keeps its own permission checks inside sw.js/m3dl-push.js; the worker
// itself is also the offline layer (cached important pages + assets), so it
// must load regardless of notification permission. Registration is
// idempotent - m3dl-push.js reuses the very same registration.
// ============================================================
if (typeof navigator !== "undefined" && "serviceWorker" in navigator && typeof window !== "undefined" && window.isSecureContext !== false) {
  var __registerSw = function () {
    try {
      navigator.serviceWorker.register("sw.js", { scope: "./" }).catch(function () { /* offline support is best-effort */ });
    } catch (e) { /* ignore */ }
  };
  if (document.readyState === "complete" || document.readyState === "interactive") {
    setTimeout(__registerSw, 800);
  } else {
    document.addEventListener("DOMContentLoaded", function () { setTimeout(__registerSw, 800); });
  }
}

// ============================================================
// MAINTENANCE / KILL-SWITCH SCREEN — every app page.
// The Command Center writes system.maintenance / system.killswitch into
// AppSettings; the core API then answers503 {code:'MAINTENANCE' |
// 'SERVICE_DISABLED', message}. We intercept those503s once and show a
// BRANDED full-screen notice instead of broken pages / endless spinners.
// ============================================================
(function () {
  if (typeof window === 'undefined' || window.__m3dlMaintenanceHooked) return;
  window.__m3dlMaintenanceHooked = true;

  var originalFetch = window.fetch;
  window.fetch = function () {
    var args = arguments;
    return originalFetch.apply(this, args).then(function (res) {
      if (res && res.status === 503) {
        res
          .clone()
          .json()
          .then(function (body) {
            if (body && (body.code === 'MAINTENANCE' || body.code === 'SERVICE_DISABLED')) {
              window.m3dlShowMaintenance(body);
            }
          })
          .catch(function () { /* non-JSON503 (proxy etc.) - ignore */ });
      }
      return res;
    });
  };

  window.m3dlShowMaintenance = function (body) {
    if (document.getElementById('m3dlMaintOverlay')) return;
    var kill = body.code === 'SERVICE_DISABLED';
    var title = kill ? 'التطبيق متوقف مؤقتًا' : 'التطبيق تحت الصيانة';
    var msg =
      (body.message && String(body.message)) ||
      (kill
        ? 'نوقف الخدمة مؤقتًا لأسباب تقنية — سنعود قريبًا.'
        : 'نعمل على تحسينات مجدولة — سنعود خلال قليل.');
    var el = document.createElement('div');
    el.id = 'm3dlMaintOverlay';
    el.style.cssText =
      'position:fixed;inset:0;z-index:2147483000;display:flex;align-items:center;justify-content:center;' +
      'padding:24px;background:radial-gradient(900px 500px at 80% -10%, rgba(37,99,235,.22), transparent 60%), #0F1115;' +
      'font-family:"Segoe UI",Tahoma,Arial,sans-serif;text-align:center;';
    el.innerHTML =
      '<div style="max-width:360px">' +
      '<img src="m3dl-logo.png" alt="M3DL" style="width:74px;height:74px;border-radius:20px;box-shadow:0 0 0 1px rgba(59,130,246,.35),0 10px 30px rgba(0,0,0,.5)" onerror="this.style.display=\'none\'">' +
      '<div style="display:inline-block;background:' + (kill ? 'rgba(239,68,68,.15)' : 'rgba(245,158,11,.15)') + ';border:1px solid ' + (kill ? 'rgba(239,68,68,.45)' : 'rgba(245,158,11,.45)') + ';color:' + (kill ? '#fecaca' : '#fde68a') + ';border-radius:999px;padding:6px 16px;font-size:13px;font-weight:700;margin:16px 0 10px">' +
      (kill ? '🛑 إيقاف طارئ' : '🔧 صيانة مجدولة') +
      '</div>' +
      '<h1 style="margin:0 0 10px;font-size:24px;font-weight:800;color:#e2e8f9">' + title + '</h1>' +
      '<p style="margin:0 0 20px;color:#94a3b8;font-size:15px;line-height:1.8">' + msg + '</p>' +
      '<button id="m3dlMaintRetry" style="border:none;border-radius:14px;background:#c8f560;color:#0c111c;font-family:inherit;font-weight:800;font-size:15px;padding:12px 34px;cursor:pointer">أعد المحاولة</button>' +
      '<p style="margin:14px 0 0;color:#64748b;font-size:12px">لو استمرت المشكلة تواصل مع فريق معضل.</p>' +
      '</div>';
    document.body.appendChild(el);
    el.querySelector('#m3dlMaintRetry').addEventListener('click', function () {
      location.reload();
    });
  };
})();
