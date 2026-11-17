/**
 * معضل Web Push client — subscribe/unsubscribe the browser's push subscription.
 *
 * Flow:
 *   1. Register sw.js (site root scope).
 *   2. GET /api/push/vapid-public-key → PushManager.subscribe({ applicationServerKey }).
 *   3. POST /api/push/register with the full subscription JSON (Bearer token).
 *
 * Public API:
 *   M3DLPush.init()            — silent: if permission already granted, ensure
 *                                the subscription exists and is registered.
 *                                Called on page load; never prompts.
 *   M3DLPush.enable()          — prompts for permission (MUST be called from a
 *                                user gesture), subscribes, registers.
 *   M3DLPush.disable()         — unsubscribes + tells the server.
 *   M3DLPush.state()           — { supported, permission, subscribed, active }
 *
 * Every network call degrades to { ok:false, reason } — this module must never
 * throw into page code.
 */
(function (global) {
  var API_BASE = (global.API_BASE || '/api').replace(/\/$/, '');
  var swUrl = 'sw.js';

  function getToken() {
    try {
      return localStorage.getItem('token') || localStorage.getItem('m3dl_access_token');
    } catch (e) { return null; }
  }

  function supported() {
    return 'serviceWorker' in navigator &&
      'PushManager' in window &&
      'Notification' in window &&
      window.isSecureContext !== false;
  }

  function getReg() {
    return navigator.serviceWorker.getRegistration(swUrl === 'sw.js' ? { scope: './' } : undefined)
      .then(function (reg) { return reg || navigator.serviceWorker.register(swUrl); })
      .catch(function () { return null; });
  }

  async function api(path, options) {
    var token = getToken();
    var res = await fetch(API_BASE + path, Object.assign({
      headers: {
        'Content-Type': 'application/json',
        Accept: 'application/json',
        ...(token ? { Authorization: 'Bearer ' + token } : {}),
      },
    }, options || {}));
    var body = await res.json().catch(function () { return {}; });
    return { ok: res.ok, status: res.status, body: body };
  }

  /** Subscribe + register with the backend. Returns { ok, reason }. */
  async function subscribeAndRegister() {
    if (!supported()) return { ok: false, reason: 'unsupported' };
    if (!getToken()) return { ok: false, reason: 'not-authenticated' };

    try {
      var reg = await getReg();
      if (!reg) return { ok: false, reason: 'sw-registration-failed' };

      var keyRes = await api('/push/vapid-public-key');
      var publicKey = keyRes.ok && keyRes.body && keyRes.body.data && keyRes.body.data.publicKey;
      if (!publicKey) return { ok: false, reason: 'no-vapid-key' };

      var sub = await reg.pushManager.getSubscription();
      if (!sub) {
        sub = await reg.pushManager.subscribe({
          userVisibleOnly: true,
          applicationServerKey: urlBase64ToUint8Array(publicKey),
        });
      }

      var regRes = await api('/push/register', {
        method: 'POST',
        body: JSON.stringify({ subscription: sub.toJSON(), platform: 'web' }),
      });
      if (!regRes.ok) return { ok: false, reason: 'register-failed', status: regRes.status };
      return { ok: true };
    } catch (e) {
      return { ok: false, reason: 'error', error: String(e && e.message || e) };
    }
  }

  /** Ask permission (user gesture required) then subscribe. */
  async function enable() {
    if (!supported()) return { ok: false, reason: 'unsupported' };
    try {
      var perm = await Notification.requestPermission();
      if (perm !== 'granted') return { ok: false, reason: 'permission-' + perm };
      return await subscribeAndRegister();
    } catch (e) {
      return { ok: false, reason: 'error', error: String(e && e.message || e) };
    }
  }

  /** Unsubscribe from push + unregister server-side. */
  async function disable() {
    if (!supported()) return { ok: false, reason: 'unsupported' };
    try {
      var reg = await navigator.serviceWorker.getRegistration();
      var sub = reg && await reg.pushManager.getSubscription();
      if (sub) {
        var endpoint = sub.endpoint;
        await sub.unsubscribe();
        if (getToken()) {
          await api('/push/unregister', {
            method: 'DELETE',
            body: JSON.stringify({ endpoint: endpoint }),
          });
        }
      }
      return { ok: true };
    } catch (e) {
      return { ok: false, reason: 'error', error: String(e && e.message || e) };
    }
  }

  /**
   * Silent init for page load: re-register only when the user already granted
   * permission (no prompt). Repairs subscriptions that expired or were made on
   * another device state.
   */
  async function init() {
    if (!supported()) return { ok: false, reason: 'unsupported' };
    if (Notification.permission !== 'granted') return { ok: false, reason: 'permission-' + Notification.permission };
    return await subscribeAndRegister();
  }

  async function state() {
    var base = {
      supported: supported(),
      permission: supported() ? Notification.permission : 'unsupported',
      subscribed: false,
      active: false,
    };
    if (!supported()) return base;
    try {
      var reg = await navigator.serviceWorker.getRegistration();
      var sub = reg && await reg.pushManager.getSubscription();
      base.subscribed = !!sub;
      base.active = base.subscribed && base.permission === 'granted';
    } catch (e) { /* keep defaults */ }
    return base;
  }

  /** base64url VAPID key → Uint8Array for applicationServerKey. */
  function urlBase64ToUint8Array(base64String) {
    var padding = '='.repeat((4 - (base64String.length % 4)) % 4);
    var base64 = (base64String + padding).replace(/-/g, '+').replace(/_/g, '/');
    var raw = atob(base64);
    var output = new Uint8Array(raw.length);
    for (var i = 0; i < raw.length; i++) output[i] = raw.charCodeAt(i);
    return output;
  }

  global.M3DLPush = {
    init: init,
    enable: enable,
    disable: disable,
    state: state,
    supported: supported,
  };

  // Silent auto-init: on every page load, if the user is logged in AND already
  // granted permission, make sure the subscription exists and is registered
  // server-side (repairs expired/rotated subscriptions). Never prompts.
  function autoInit() {
    try {
      if (!supported() || Notification.permission !== 'granted') return;
      if (!getToken()) return;
      init();
    } catch (e) { /* never break the page */ }
  }
  if (typeof document !== 'undefined') {
    if (document.readyState === 'complete' || document.readyState === 'interactive') {
      setTimeout(autoInit, 1500);
    } else {
      document.addEventListener('DOMContentLoaded', function () { setTimeout(autoInit, 1500); });
    }
  }
})(typeof window !== 'undefined' ? window : global);
