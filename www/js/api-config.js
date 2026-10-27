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
    if (!role) return false;
    var scalar = 'm3dl_onboarding_role_done_' + role;
    var uid = window.m3dlCurrentUserId();
    if (uid) {
      try {
        var map = JSON.parse(localStorage.getItem(__obUsersKey) || '{}');
        if (map[uid] && map[uid][role]) return true;
        // Migrate the pre-existing device-level flag to this user so nothing
        // that was already completed ever shows up twice.
        if (localStorage.getItem(scalar)) {
          map[uid] = map[uid] || {};
          map[uid][role] = 1;
          localStorage.setItem(__obUsersKey, JSON.stringify(map));
          return true;
        }
      } catch (e) { /* fall through */ }
      return false;
    }
    try { return !!localStorage.getItem(scalar); } catch (e) { return false; }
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

if (typeof module !== "undefined" && module.exports) {
  module.exports = { API_BASE, SOCKET_BASE };
}
