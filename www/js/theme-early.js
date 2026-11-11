// Apply the saved theme before page content is painted.
//
// The release bootstrap injects this logic INLINE (see
// scripts/prepare-theme-release.js) because an external <script src> has to be
// fetched and can lose the race against the stylesheets - which painted the
// page light for a frame on every navigation. This file stays as the shared,
// idempotent implementation for pages that reference it directly; it must stay
// behaviour-identical to the injected body snippet.
(function () {
  try {
    var h = document.documentElement;
    var b = document.body;
    if (!b) return;

    var mode = localStorage.getItem('m3dl_theme_mode');
    var dark;
    if (mode === 'dark') dark = true;
    else if (mode === 'light') dark = false;
    else if (mode === 'system') dark = !!(window.matchMedia && window.matchMedia('(prefers-color-scheme: dark)').matches);
    else dark = localStorage.getItem('darkMode') === 'true' || localStorage.getItem('m3dl_theme') === 'dark';

    if (dark) b.classList.add('dark-mode');

    function sync() {
      var isDark = b.classList.contains('dark-mode');
      if (isDark) {
        h.classList.add('dark-mode');
        h.setAttribute('data-theme', 'dark');
        h.style.backgroundColor = '#0F1115';
        h.style.colorScheme = 'dark';
      } else {
        h.classList.remove('dark-mode');
        h.setAttribute('data-theme', 'light');
        h.style.backgroundColor = '';
        h.style.colorScheme = '';
      }
    }

    sync();
    if (window.MutationObserver) {
      new MutationObserver(sync).observe(b, { attributes: true, attributeFilter: ['class'] });
    }
  } catch (e) { /* Storage may be unavailable. */ }
}());
