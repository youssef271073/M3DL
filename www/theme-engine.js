// theme-engine.js — Next-gen Theme Engine (Experimental)
// Layers ON TOP of the existing dark-mode system (body.dark-mode + localStorage keys).
// Adds: light / dark / system modes + a circular-reveal toggle transition.
// Does NOT replace dark-mode-global.js — reuses its toggle for persistence/toast.
(function () {
  'use strict';

  var MODE_KEY = 'm3dl_theme_mode'; // 'light' | 'dark' | 'system'
  var mq = window.matchMedia ? window.matchMedia('(prefers-color-scheme: dark)') : null;

  function ls(k) { try { return localStorage.getItem(k); } catch (e) { return null; } }
  function setLs(k, v) { try { localStorage.setItem(k, v); } catch (e) {} }

  function prefersReducedMotion() {
    return window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  }
  function supportsClip() {
    return typeof CSS !== 'undefined' && CSS.supports && CSS.supports('clip-path', 'circle(1px at 1px 1px)');
  }

  function systemIsDark() { return !!(mq && mq.matches); }

  // Current stored mode (migrates from legacy darkMode / m3dl_theme keys)
  function mode() {
    var m = ls(MODE_KEY);
    if (m === 'light' || m === 'dark' || m === 'system') return m;
    // Honor an explicit legacy choice before falling back to system.
    if (ls('darkMode') === 'true' || ls('m3dl_theme') === 'dark') return 'dark';
    if (ls('darkMode') === 'false' || ls('m3dl_theme') === 'light') return 'light';
    return 'system'; // brand-new users follow the OS
  }

  function resolvedDark() {
    var m = mode();
    return m === 'system' ? systemIsDark() : m === 'dark';
  }

  function isDark() { return document.body && document.body.classList.contains('dark-mode'); }

  // Commit theme class + persist under both new + legacy keys (cross-compat)
  function commit(dark) {
    if (dark) {
      document.body.classList.add('dark-mode');
      setLs('darkMode', 'true');
      setLs('m3dl_theme', 'dark');
    } else {
      document.body.classList.remove('dark-mode');
      setLs('darkMode', 'false');
      setLs('m3dl_theme', 'light');
    }
    syncControls(dark);
  }

  function syncControls(dark) {
    document.querySelectorAll('#darkModeToggle').forEach(function (t) { t.checked = dark; });
    var nav = document.getElementById('navThemeToggle');
    if (nav) nav.innerHTML = dark ? '☀️' : '🌙';
    var navBtn = document.querySelector('.theme-toggle-btn');
    if (navBtn) navBtn.setAttribute('aria-pressed', dark ? 'true' : 'false');
    // reflect resolved mode on any [data-theme] root consumers
    document.documentElement.setAttribute('data-theme', dark ? 'dark' : 'light');
  }

  // Circular reveal: a full-screen overlay of the TARGET background grows from
  // (x,y), we swap the theme class mid-way (hidden under the overlay), then fade out.
  function runReveal(toDark, x, y, onSwap) {
    var color = toDark ? '#0F1115' : '#f8fafc';
    var overlay = document.createElement('div');
    overlay.className = 'theme-reveal-overlay';
    overlay.style.background = color;
    var r = Math.hypot(
      Math.max(x, window.innerWidth - x),
      Math.max(y, window.innerHeight - y)
    ) + 8;
    overlay.style.clipPath = 'circle(0px at ' + x + 'px ' + y + 'px)';
    document.body.appendChild(overlay);
    void overlay.offsetWidth; // reflow to register start state
    // Fast reveal: 300ms grow (was 520ms — the toggle felt sluggish)
    overlay.style.transition = 'clip-path 300ms cubic-bezier(0.22,0.8,0.3,1)';
    overlay.style.clipPath = 'circle(' + r + 'px at ' + x + 'px ' + y + 'px)';

    setTimeout(function () {
      if (typeof onSwap === 'function') onSwap();
    }, 130);

    setTimeout(function () {
      overlay.style.transition = 'opacity 120ms ease';
      overlay.style.opacity = '0';
      setTimeout(function () {
        if (overlay.parentNode) overlay.parentNode.removeChild(overlay);
      }, 130);
    }, 300);
  }

  // ---- Public API ----
  // Capture the ORIGINAL global toggles (navigation.js `toggleTheme` on most
  // pages, dark-mode-global.js `toggleDarkMode` on owner pages) and put the
  // circular reveal IN FRONT of them — their persistence/toast/icon-crossfade
  // logic keeps running untouched at the swap point.
  var wraps = {}; // name -> { orig, fn }

  function originFor(e) {
    if (e && typeof e.clientX === 'number' && e.clientX > 0) {
      return { x: e.clientX, y: e.clientY };
    }
    // onclick="toggleTheme()" passes no event — grow the reveal from the
    // toggle button itself so the animation reads as "the button did it".
    var btn = document.querySelector('.theme-toggle-btn') ||
              document.getElementById('navThemeToggle');
    if (btn) {
      var r = btn.getBoundingClientRect();
      if (r.width || r.height) return { x: r.left + r.width / 2, y: r.top + r.height / 2 };
    }
    return { x: window.innerWidth / 2, y: window.innerHeight / 2 };
  }

  function runWithReveal(origFn, e) {
    if (!document.body) return;
    var toDark = !isDark();
    var o = originFor(e);
    setLs(MODE_KEY, toDark ? 'dark' : 'light'); // leaving "system" on manual toggle

    var swap = function () {
      if (typeof origFn === 'function') {
        origFn(e); // original: class toggle + persist both keys + icon anim (+ toast)
      } else {
        commit(toDark);
        if (typeof showToast === 'function') {
          showToast(toDark ? '🌙 الوضع الليلي مفعل' : '☀️ الوضع النهاري مفعل', 'success');
        }
      }
      syncControls(toDark);
    };

    if (prefersReducedMotion() || !supportsClip()) { swap(); return; }

    document.body.classList.add('theme-transitioning');
    runReveal(toDark, o.x, o.y, swap);
    setTimeout(function () { document.body.classList.remove('theme-transitioning'); }, 340);
  }

  // Wrap a global toggle once; re-wrap if a late-loading script (inline
  // function declarations / defer scripts) replaced our wrapper.
  function ensureWrapped(name) {
    var current = window[name];
    if (typeof current !== 'function') return;
    if (wraps[name] && current === wraps[name].fn) return; // already ours
    var orig = current;
    var fn = function (e) { runWithReveal(orig, e); };
    wraps[name] = { orig: orig, fn: fn };
    window[name] = fn;
  }

  function toggleFrom(e) { // kept for window.m3dlTheme.toggle + older callers
    var orig = (wraps['toggleDarkMode'] && wraps['toggleDarkMode'].orig) ||
               (wraps['toggleTheme'] && wraps['toggleTheme'].orig);
    runWithReveal(typeof orig === 'function' ? orig : null, e);
  }

  // Set a mode directly: 'light' | 'dark' | 'system' (no reveal — instant)
  function set(m) {
    if (m !== 'light' && m !== 'dark' && m !== 'system') return;
    setLs(MODE_KEY, m);
    var dark = m === 'system' ? systemIsDark() : m === 'dark';
    if (document.body) commit(dark);
  }

  window.m3dlTheme = {
    mode: mode,
    isDark: isDark,
    resolvedDark: resolvedDark,
    set: set,
    toggle: toggleFrom
  };

  // Enhance the global toggles with the reveal transition.
  ensureWrapped('toggleDarkMode');
  ensureWrapped('toggleTheme');
  function reassertWraps() {
    ensureWrapped('toggleDarkMode');
    ensureWrapped('toggleTheme');
  }

  // React to OS theme changes while in "system" mode
  function onSystemChange() {
    if (mode() === 'system' && document.body) commit(systemIsDark());
  }
  if (mq) {
    if (mq.addEventListener) mq.addEventListener('change', onSystemChange);
    else if (mq.addListener) mq.addListener(onSystemChange);
  }

  // Apply stored theme as early as possible
  function boot() {
    reassertWraps();
    if (!document.body) return;
    var dark = resolvedDark();
    commit(dark);
    document.documentElement.setAttribute('data-theme', dark ? 'dark' : 'light');
  }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', boot);
  else boot();
  // Late <script> blocks / defer scripts can (re)define the toggles after us.
  window.addEventListener('load', reassertWraps);
})();
