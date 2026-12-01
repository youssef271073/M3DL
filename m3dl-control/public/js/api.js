/**
 * Command Center shared client: fetch wrapper (control session cookie +
 * anti-CSRF header), session guard, toast, modal helpers, intro animation.
 * Zero dependencies - one file, instant.
 */
(function () {
  'use strict';

  function toast(msg, type) {
    var box = document.getElementById('toastBox');
    if (!box) {
      box = document.createElement('div');
      box.id = 'toastBox';
      document.body.appendChild(box);
    }
    var t = document.createElement('div');
    t.className = 'toast ' + (type || '');
    t.textContent = msg;
    box.appendChild(t);
    setTimeout(function () {
      t.style.opacity = '0';
      t.style.transition = 'opacity .3s';
      setTimeout(function () { t.remove(); }, 320);
    }, 3200);
  }

  async function call(path, options) {
    var opts = options || {};
    var res;
    try {
      res = await fetch(path, {
        method: opts.method || 'GET',
        headers: {
          'Content-Type': 'application/json',
          Accept: 'application/json',
          'X-Control-Client': 'web',
        },
        body: opts.body !== undefined ? JSON.stringify(opts.body) : undefined,
        credentials: 'same-origin',
      });
    } catch (netErr) {
      // file:// or a static-only server: no Control API reachable at all
      var e = new Error('NO_SERVER');
      e.isNetwork = true;
      throw e;
    }
    var body = await res.json().catch(function () { return {}; });
    if (res.status === 401 && !opts.allow401) {
      // expired control session -> back to login, but never loop on the login page itself
      var onLogin = /index\.html$/.test(location.pathname) || location.pathname === '/' || location.pathname === '';
      if (!onLogin) location.href = 'index.html';
      throw new Error('SESSION_EXPIRED');
    }
    if (!res.ok) {
      var err = new Error(body.message || 'Request failed');
      err.code = body.code;
      err.status = res.status;
      throw err;
    }
    return body.data;
  }

  /** Boot guard for module pages: validates the session, then runs render(). */
  async function guard(render) {
    try {
      var data = await call('/api/auth-session', { allow401: true });
      if (!data) { location.href = 'index.html'; return; }
      var emailEl = document.getElementById('adminEmail');
      if (emailEl && data.admin) emailEl.textContent = data.admin.email;
      if (typeof render === 'function') render(data.admin);
    } catch (e) {
      if (e.isNetwork) {
        // Opened as file:// or a static host without the Control API:
        // stop the endless skeletons and say exactly what to do.
        var main = document.querySelector('main.content') || document.body;
        main.querySelectorAll('.skel').forEach(function (s) { s.remove(); });
        var box = document.createElement('div');
        box.className = 'panel';
        box.style.cssText = 'border-color:rgba(239,68,68,.5);margin-bottom:14px';
        box.innerHTML =
          '<h3 style="color:#fca5a5;margin-bottom:6px">تعذّر الاتصال بالخادم</h3>' +
          '<div class="sub" style="margin:0">الصفحة مفتوحة <b>بدون خادم API</b> (ملف مباشر أو استضافة ساكنة).<br>' +
          'شغّل محليًا: <code style="direction:ltr;display:inline-block">node dev-server.js</code> ثم افتح ' +
          '<b style="direction:ltr;display:inline-block">http://127.0.0.1:8123</b><br>' +
          'أو انتظر النسخة المنشورة على Vercel (تُعلن هنا).</div>';
        main.insertBefore(box, main.firstChild);
        return;
      }
      if (e.message !== 'SESSION_EXPIRED') toast(e.message, 'err');
    }
  }

  /** Intro overlay: logo flies from top-left, spins at center, page starts. */
  function runIntro() {
    var overlay = document.getElementById('introOverlay');
    if (!overlay) return;
    var reduced = window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    var hold = reduced ? 60 : 1350;
    setTimeout(function () {
      overlay.classList.add('done');
      setTimeout(function () { overlay.remove(); }, 500);
    }, hold);
  }

  function modal(id, show) {
    var el = document.getElementById(id);
    if (!el) return;
    el.classList.toggle('show', show !== false);
  }

  function esc(s) {
    return String(s == null ? '' : s)
      .replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;').replace(/'/g, '&#39;');
  }

  window.CC = { call: call, guard: guard, toast: toast, runIntro: runIntro, modal: modal, esc: esc };

  document.addEventListener('DOMContentLoaded', function () {
    runIntro();
    // close modals via backdrop click
    document.addEventListener('click', function (e) {
      if (e.target && e.target.classList && e.target.classList.contains('overlay')) {
        e.target.classList.remove('show');
      }
    });
    document.addEventListener('keydown', function (e) {
      if (e.key === 'Escape') {
        document.querySelectorAll('.overlay.show').forEach(function (o) { o.classList.remove('show'); });
      }
    });
  });
})();
