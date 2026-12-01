/**
 * Shell: injects the sidebar + topbar chrome on every module page and
 * wires the mobile menu + logout. Pages only declare <body data-page="...">
 * and provide <main class="content">.
 */
(function () {
  'use strict';

  var ICONS = {
    overview: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><rect x="3" y="3" width="7" height="9" rx="1.5"/><rect x="14" y="3" width="7" height="5" rx="1.5"/><rect x="14" y="12" width="7" height="9" rx="1.5"/><rect x="3" y="16" width="7" height="5" rx="1.5"/></svg>',
    system: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><path d="M12 15a3 3 0 100-6 3 3 0 000 6z"/><path d="M19.4 15a1.65 1.65 0 00.33 1.82l.06.06a2 2 0 11-2.83 2.83l-.06-.06a1.65 1.65 0 00-1.82-.33 1.65 1.65 0 00-1 1.51V21a2 2 0 11-4 0v-.09A1.65 1.65 0 008 19.4a1.65 1.65 0 00-1.82.33l-.06.06a2 2 0 11-2.83-2.83l.06-.06a1.65 1.65 0 00.33-1.82 1.65 1.65 0 00-1.51-1H3a2 2 0 110-4h.09A1.65 1.65 0 004.6 9a1.65 1.65 0 00-.33-1.82l-.06-.06a2 2 0 112.83-2.83l.06.06a1.65 1.65 0 001.82.33H9a1.65 1.65 0 001-1.51V3a2 2 0 114 0v.09a1.65 1.65 0 001 1.51 1.65 1.65 0 001.82-.33l.06-.06a2 2 0 112.83 2.83l-.06.06a1.65 1.65 0 00-.33 1.82V9a1.65 1.65 0 001.51 1H21a2 2 0 110 4h-.09a1.65 1.65 0 00-1.51 1z"/></svg>',
    security: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><path d="M12 22s8-4 8-10V5l-8-3-8 3v7c0 6 8 10 8 10z"/><path d="M9 12l2 2 4-4"/></svg>',
    deploys: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><circle cx="12" cy="12" r="3"/><path d="M19.4 15a1.65 1.65 0 00.33 1.82l.06.06a2 2 0 11-2.83 2.83l-.06-.06a1.65 1.65 0 00-1.82-.33 1.65 1.65 0 00-1 1.51V21a2 2 0 11-4 0v-.09A1.65 1.65 0 008 19.4a1.65 1.65 0 00-1.82.33l-.06.06a2 2 0 11-2.83-2.83l.06-.06a1.65 1.65 0 00.33-1.82 1.65 1.65 0 00-1.51-1H3a2 2 0 110-4h.09A1.65 1.65 0 004.6 9a1.65 1.65 0 00-.33-1.82l-.06-.06a2 2 0 112.83-2.83l.06.06a1.65 1.65 0 001.82.33H9a1.65 1.65 0 001-1.51V3a2 2 0 114 0v.09a1.65 1.65 0 001 1.51 1.65 1.65 0 001.82-.33l.06-.06a2 2 0 112.83 2.83l-.06.06a1.65 1.65 0 00-.33 1.82V9a1.65 1.65 0 001.51 1H21a2 2 0 110 4h-.09a1.65 1.65 0 00-1.51 1z"/></svg>',
    logs: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><path d="M14 2H6a2 2 0 00-2 2v16a2 2 0 002 2h12a2 2 0 002-2V8z"/><path d="M14 2v6h6"/><path d="M8 13h8"/><path d="M8 17h5"/></svg>',
  };

  var LINKS = [
    { href: 'dashboard.html', key: 'overview', label: 'نظرة عامة', icon: 'overview' },
    { href: 'system.html', key: 'system', label: 'التحكم بالنظام', icon: 'system' },
    { href: 'security.html', key: 'security', label: 'الأمن والسجل', icon: 'security' },
    { href: 'deployments.html', key: 'deployments', label: 'عمليات النشر', icon: 'deploys' },
    { href: 'logs.html', key: 'logs', label: 'السجلات والأخطاء', icon: 'logs' },
  ];

  document.addEventListener('DOMContentLoaded', function () {
    var body = document.body;
    var page = body.getAttribute('data-page') || 'overview';
    var title = body.getAttribute('data-title') || 'Command Center';

    var shell = document.createElement('div');
    shell.className = 'shell';
    shell.innerHTML =
      '<div class="scrim" id="scrim"></div>' +
      '<aside class="sidebar" id="sidebar">' +
        '<div class="side-brand"><img src="m3dl-logo.png" alt="M3DL"><div><b>M3DL</b><small>COMMAND CENTER</small></div></div>' +
        '<nav class="nav">' +
          LINKS.map(function (l) {
            return '<a href="' + l.href + '" class="' + (l.key === page ? 'active' : '') + '">' + ICONS[l.icon] + '<span>' + l.label + '</span></a>';
          }).join('') +
        '</nav>' +
        '<div class="side-foot">Super Owner access only<br>Session expires in30 min</div>' +
      '</aside>' +
      '<div class="main">' +
        '<header class="topbar">' +
          '<button class="menu-btn" id="menuBtn" aria-label="menu">☰</button>' +
          '<h2>' + title + '</h2><div class="spacer"></div>' +
          '<div class="admin-chip">🔐 <b id="adminEmail">...</b></div>' +
          '<button class="btn btn-ghost btn-sm" id="logoutBtn">خروج</button>' +
        '</header>' +
      '</div>';

    // move the page's <main> into the shell
    var main = document.querySelector('main.content');
    document.body.insertBefore(shell, document.body.firstChild);
    if (main) shell.querySelector('.main').appendChild(main);

    // mobile menu
    var sidebar = document.getElementById('sidebar');
    var scrim = document.getElementById('scrim');
    function closeMenu() { sidebar.classList.remove('open'); scrim.classList.remove('show'); }
    document.getElementById('menuBtn').addEventListener('click', function () {
      sidebar.classList.toggle('open');
      scrim.classList.toggle('show');
    });
    scrim.addEventListener('click', closeMenu);
    sidebar.querySelectorAll('a').forEach(function (a) { a.addEventListener('click', closeMenu); });

    // logout
    document.getElementById('logoutBtn').addEventListener('click', async function () {
      try { await CC.call('/api/auth-logout', { method: 'POST', body: {} }); } catch (e) { /* session may be gone */ }
      location.href = 'index.html';
    });
  });
})();
