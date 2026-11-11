/**
 * M3DL social sign-in (Google / Apple) + Capacitor glue.
 *
 * - Built on the EXISTING backend session flow: after Supabase hands the
 *   session back in the URL fragment we call POST /auth/login (Bearer) and,
 *   for brand-new accounts only, POST /auth/complete-registration — the very
 *   same endpoints the email/password screens use. No second auth system,
 *   no duplicate Prisma users, roles always come from the stored account.
 * - Native (Capacitor): OAuth result returns through the com.m3dl:// deep
 *   link via the App plugin; tokens are stored in this WebView's storage.
 * - Also registers the Android back button, keyboard inset handling and a
 *   proactive token refresh timer. Every page that loads js/api-config.js
 *   gets this file automatically, so nothing has to be duplicated per page.
 * - Never logs tokens.
 */
(function () {
  'use strict';

  var TOKEN_KEY = 'token';
  var TOKEN_KEY_ALT = 'm3dl_access_token';
  var REFRESH_KEY = 'm3dl_refresh_token';
  var EXP_KEY = 'm3dl_token_exp';
  var PENDING_KEY = 'm3dl_oauth_pending';

  // Social sign-in ships disabled until BOTH the Supabase providers
  // (Google/Apple) are configured AND the backend /auth/oauth/* routes are
  // deployed. Flip to true in the release that enables them — the buttons
  // stay hidden otherwise so users never hit a dead flow.
  var OAUTH_ENABLED = false;

  var HOME_BY_ROLE = {
    trainee: 'trainee-home.html',
    coach: 'coach-home.html',
    owner: 'owner-home.html',
    super_owner: 'owner-home.html',
  };

  function apiBase() {
    return (typeof window !== 'undefined' && window.API_BASE) || '/api';
  }

  function isNative() {
    try {
      return !!(window.Capacitor && typeof window.Capacitor.isNativePlatform === 'function'
        && window.Capacitor.isNativePlatform());
    } catch (e) { return false; }
  }

  function plugin(name) {
    try {
      return !!(window.Capacitor && window.Capacitor.Plugins && window.Capacitor.Plugins[name]);
    } catch (e) { return false; }
  }

  function saveSession(token, refreshToken, expiresIn) {
    localStorage.setItem(TOKEN_KEY, token);
    localStorage.setItem(TOKEN_KEY_ALT, token);
    if (refreshToken) localStorage.setItem(REFRESH_KEY, refreshToken);
    if (expiresIn) localStorage.setItem(EXP_KEY, String(Date.now() + expiresIn * 1000));
  }

  function getRefreshToken() { try { return localStorage.getItem(REFRESH_KEY); } catch (e) { return null; } }
  function getToken() {
    try { return localStorage.getItem(TOKEN_KEY) || localStorage.getItem(TOKEN_KEY_ALT); } catch (e) { return null; }
  }
  function clearSession() {
    [TOKEN_KEY, TOKEN_KEY_ALT, REFRESH_KEY, EXP_KEY, 'user', 'm3dl_user'].forEach(function (k) {
      try { localStorage.removeItem(k); } catch (e) { /* ignore */ }
    });
  }

  function parseParams(raw) {
    var out = {};
    if (!raw) return out;
    String(raw).replace(/^[#?]/, '').split('&').forEach(function (pair) {
      if (!pair) return;
      var i = pair.indexOf('=');
      var k = i < 0 ? pair : pair.slice(0, i);
      var v = i < 0 ? '' : pair.slice(i + 1);
      try { out[decodeURIComponent(k)] = decodeURIComponent(v.replace(/\+/g, ' ')); } catch (e) { out[k] = v; }
    });
    return out;
  }

  function status(msg, isError) {
    var el = document.getElementById('oauthStatus');
    if (el) {
      el.textContent = msg;
      el.style.color = isError ? '#b91c1c' : '#166534';
      el.hidden = false;
    }
  }

  async function postJson(path, body, token) {
    var headers = { 'Content-Type': 'application/json', Accept: 'application/json' };
    if (token) headers.Authorization = 'Bearer ' + token;
    var res = await fetch(apiBase() + path, {
      method: 'POST',
      headers: headers,
      body: JSON.stringify(body || {}),
    });
    var data = null;
    try { data = await res.json(); } catch (e) { /* empty body */ }
    return { ok: res.ok, status: res.status, data: data };
  }

  /* ---------------- bootstrap after OAuth hand-off ---------------- */

  async function handleSession(raw) {
    var p = parseParams(raw);

    if (p.error || p.error_description) {
      status(decodeURIComponent(p.error_description || p.error || 'تعذر إكمال تسجيل الدخول'), true);
      return;
    }

    var pending = {};
    try { pending = JSON.parse(localStorage.getItem(PENDING_KEY) || '{}') || {}; } catch (e) { pending = {}; }
    if (p.state) {
      try {
        var body = p.state.split('.')[0];
        var decoded = JSON.parse(atob(body.replace(/-/g, '+').replace(/_/g, '/')));
        if (decoded.role) pending.role = decoded.role;
        if (decoded.p) pending.provider = decoded.p;
      } catch (e) { /* state is optional for us */ }
    }

    var token = p.access_token || p.token;
    var refreshToken = p.refresh_token;
    var expiresIn = p.expires_in ? parseInt(p.expires_in, 10) : null;
    if (!token) {
      status('لم يصل توكن الجلسة — حاول مرة أخرى', true);
      return;
    }

    saveSession(token, refreshToken, expiresIn);

    try {
      status('جارٍ إكمال تسجيل الدخول...');

      // Role preference only applies to brand-new sign-ups; the backend
      // refuses privileged roles and never changes an existing account.
      if (pending.role) {
        try {
          await postJson('/auth/oauth/select-role', { role: pending.role }, token);
        } catch (e) { /* non fatal */ }
      }

      var login = await postJson('/auth/login', {}, token);
      var payload = login.data && (login.data.data || login.data);
      var user = payload && payload.user;

      if (!login.ok && login.status === 404) {
        // First social sign-in → reuse the existing registration endpoint.
        var reg = await postJson('/auth/complete-registration', {}, token);
        if (!reg.ok) {
          var regMsg = (reg.data && reg.data.message) || '';
          clearSession();
          if (/23505|duplicate|unique/i.test(regMsg) || reg.status === 409) {
            status('البريد مسجّل بالفعل — سجّل دخول بالبريد وكلمة المرور', true);
          } else {
            status(regMsg || 'تعذر إنشاء الحساب الجديد', true);
          }
          setTimeout(function () { window.location.href = 'login-trainee.html'; }, 2600);
          return;
        }
        login = await postJson('/auth/login', {}, token);
        payload = login.data && (login.data.data || login.data);
        user = payload && payload.user;
      }

      if (!login.ok || !user) {
        var msg = (login.data && login.data.message) || 'تعذر إكمال تسجيل الدخول';
        status(msg, true);
        return;
      }

      localStorage.setItem('user', JSON.stringify(user));
      localStorage.setItem('m3dl_user', JSON.stringify(user));
      var role = user.role || pending.role || 'trainee';
      localStorage.setItem('m3dl_user_role', role);
      try { localStorage.removeItem(PENDING_KEY); } catch (e) { /* ignore */ }

      var doneKey = 'm3dl_onboarding_role_done_' + role;
      var done = null;
      try {
        done = window.m3dlOnboardingSeen ? window.m3dlOnboardingSeen(role) : localStorage.getItem(doneKey);
      } catch (e) { /* ignore */ }
      var target = done ? (HOME_BY_ROLE[role] || 'index.html')
        : 'onboarding.html?mode=role&role=' + encodeURIComponent(role);
      status('تم تسجيل الدخول بنجاح');
      window.location.href = target;
    } catch (err) {
      status('تعذر الاتصال بالخادم — حاول مرة أخرى', true);
    }
  }

  /* ---------------- start the flow ---------------- */

  async function start(provider, role) {
    var native = isNative();
    var redirect = native ? 'com.m3dl://oauth-callback'
      : window.location.origin + '/oauth-callback.html';
    try {
      localStorage.setItem(PENDING_KEY, JSON.stringify({ role: role || null, provider: provider }));
    } catch (e) { /* ignore */ }

    try {
      var res = await postJson('/auth/oauth/start', { provider: provider, role: role || null, redirect: redirect });
      if (!res.ok || !res.data || !(res.data.data || res.data).url) {
        throw new Error((res.data && res.data.message) || 'تعذر بدء تسجيل الدخول الاجتماعي');
      }
      var url = (res.data.data || res.data).url;
      if (native) {
        // System browser: full Supabase/provider UI, then back via deep link.
        if (window.Capacitor && window.Capacitor.Plugins && window.Capacitor.Plugins.Browser
          && typeof window.Capacitor.Plugins.Browser.open === 'function') {
          window.Capacitor.Plugins.Browser.open({ url: url });
        } else {
          window.open(url, '_system');
        }
      } else {
        window.location.href = url;
      }
    } catch (err) {
      status(err.message || 'تعذر بدء تسجيل الدخول الاجتماعي', true);
      var buttons = document.querySelectorAll('[data-provider]');
      Array.prototype.forEach.call(buttons, function (b) { b.disabled = false; });
    }
  }

  /* ---------------- token refresh ---------------- */

  var refreshing = false;
  async function refreshIfNeeded() {
    if (refreshing) return;
    var refreshToken = getRefreshToken();
    var token = getToken();
    if (!token || !refreshToken) return;
    var exp = 0;
    try { exp = parseInt(localStorage.getItem(EXP_KEY) || '0', 10); } catch (e) { exp = 0; }
    // Email/password logins didn't always persist EXP_KEY — read the JWT's own
    // `exp` claim (payload is the middle base64url segment) as a fallback.
    if (!exp) exp = expiryFromJwt(token);
    if (exp && exp - Date.now() > 5 * 60 * 1000) return; // >5 min left

    refreshing = true;
    try {
      var res = await postJson('/auth/oauth/refresh', { refresh_token: refreshToken });
      if (res.ok && res.data && (res.data.data || res.data).token) {
        var d = res.data.data || res.data;
        saveSession(d.token, d.refresh_token, d.expires_in);
      } else if (res.status === 401) {
        clearSession();
      }
    } catch (e) { /* transient — retry next tick */ }
    refreshing = false;
  }

  // Read the `exp` claim (unix seconds) out of a JWT without verifying it —
  // only used to decide WHEN to refresh, never for authentication.
  function expiryFromJwt(jwt) {
    try {
      var parts = String(jwt).split('.');
      if (parts.length < 2) return 0;
      var b64 = parts[1].replace(/-/g, '+').replace(/_/g, '/');
      while (b64.length % 4) b64 += '=';
      var json = atob(b64);
      var payload = JSON.parse(json);
      return payload && payload.exp ? payload.exp * 1000 : 0;
    } catch (e) { return 0; }
  }

  /* ---------------- Capacitor glue ---------------- */

  function installNativeHooks() {
    if (!isNative()) return;

    // Android back button: history first, then leave the app gracefully.
    try {
      var App = window.Capacitor.Plugins && window.Capacitor.Plugins.App;
      if (App && typeof App.addListener === 'function') {
        App.addListener('backButton', function () {
          if (window.history.length > 1) window.history.back();
          else if (App.minimizeApp) App.minimizeApp();
          else if (App.exitApp) App.exitApp();
        });
        // OAuth finished in the system browser → tokens come back here.
        App.addListener('appUrlOpen', function (event) {
          var url = event && event.url ? event.url : '';
          var idx = url.indexOf('#');
          var hash = idx >= 0 ? url.slice(idx) : '';
          if (!hash && url.indexOf('oauth-callback') < 0) return;
          if (hash) handleSession(hash);
        });
      }
    } catch (e) { /* plugin missing → web behaviour */ }

    // Keep the layout clear of the software keyboard.
    try {
      var Keyboard = window.Capacitor.Plugins && window.Capacitor.Plugins.Keyboard;
      if (Keyboard && typeof Keyboard.addListener === 'function') {
        Keyboard.addListener('keyboardWillShow', function (info) {
          document.documentElement.style.setProperty('--kb-inset', (info && info.keyboardHeight ? info.keyboardHeight : 0) + 'px');
        });
        Keyboard.addListener('keyboardWillHide', function () {
          document.documentElement.style.setProperty('--kb-inset', '0px');
        });
      }
    } catch (e) { /* ignore */ }
  }

  /**
   * Proactive session refresh — runs on WEB as well as native.
   *
   * Supabase access tokens live ~1h; without this a long-lived tab hits a 401
   * and gets bounced back to the login screen. This timer used to live inside
   * installNativeHooks() (native-only), so browsers never refreshed at all.
   */
  function installRefreshTimer() {
    refreshIfNeeded(); // renew right away if the stored token is already stale
    setInterval(refreshIfNeeded, 60 * 1000);
    document.addEventListener('visibilitychange', function () {
      if (!document.hidden) refreshIfNeeded();
    });
    window.addEventListener('focus', refreshIfNeeded);
  }

  /* ---------------- page wiring ---------------- */

  function wireButtons() {
    var groups = document.querySelectorAll('[data-m3dl-oauth]');
    Array.prototype.forEach.call(groups, function (group) {
      if (!OAUTH_ENABLED) { group.hidden = true; return; }
      var role = group.getAttribute('data-role') || null;
      var buttons = group.querySelectorAll('[data-provider]');
      Array.prototype.forEach.call(buttons, function (btn) {
        btn.addEventListener('click', function () {
          Array.prototype.forEach.call(buttons, function (b) { b.disabled = true; });
          status('جارٍ فتح صفحة تسجيل الدخول...');
          start(btn.getAttribute('data-provider'), role);
        });
      });
    });
  }

  function boot() {
    wireButtons();
    installNativeHooks();
    installRefreshTimer();
    // Web callback page: consume the hand-off right away.
    if (/oauth-callback\.html$/i.test(window.location.pathname)) {
      status('جارٍ إكمال تسجيل الدخول...');
      handleSession(window.location.hash || window.location.search);
    }
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', boot);
  } else {
    boot();
  }

  window.M3DLOAuth = {
    start: start,
    handleSession: handleSession,
    refreshIfNeeded: refreshIfNeeded,
    // Shared by the email/password login screens so they persist the refresh
    // token + expiry exactly like the social flow does.
    saveSession: saveSession,
    clearSession: clearSession,
  };
})();
