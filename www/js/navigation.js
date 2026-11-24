/**
 * معضل - Unified Navigation System
 * Generates top navbar + bottom nav for all roles
 * Include this script on every page after the CSS files
 */
(function() {
  'use strict';

  // ============================================
  // NAVIGATION CONFIGURATION PER ROLE
  // ============================================
  const NAV_CONFIG = {
    trainee: {
      brand: 'معضل',
      brandLink: 'trainee-home.html',
      // Primary row (navbar redesign): 7 clear essentials.
      // Secondary tools moved OUT of the navbar entirely:
      //   - "خطتك" (self-built plan builder) -> from التمرين page + حسابي (self-builders only)
      //   - "خطتك الغذائية" (diet builder)   -> from التغذية page + حسابي (self-builders only)
      //   - الاشتراكات والمدفوعات            -> hub from حسابي
      //   - الإعلانات                        -> inside the unified bell center
      topLinks: [
        { href: 'trainee-home.html', label: 'الرئيسية', icon: 'svg/home page button.png' },
        { href: 'trainee-workout.html', label: 'التمرين', icon: 'svg/dumbbell.png' },
        { href: 'trainee-diet.html', label: 'التغذية', icon: 'svg/diet.png' },
        { href: 'trainee-progress.html', label: 'التطور', icon: 'svg/bar-chart.png' },
        { href: 'trainee-chat.html', label: 'الشات', icon: 'svg/chat.png' },
        { href: 'trainee-store.html', label: 'متجري', icon: 'svg/package.png' },
        { href: 'trainee-myacc.html', label: 'حسابي', icon: 'svg/my-account.png' }
      ],
      bottomLinks: [
        { href: 'trainee-home.html', label: 'الرئيسية', icon: 'svg/home page button.png' },
        { href: 'trainee-workout.html', label: 'التمرين', icon: 'svg/dumbbell.png' },
        { href: 'trainee-progress.html', label: 'التطور', icon: 'svg/bar-chart.png' },
        { href: 'trainee-chat.html', label: 'الشات', icon: 'svg/chat.png' },
        { href: 'trainee-store.html', label: 'متجري', icon: 'svg/package.png' },
        { href: 'trainee-myacc.html', label: 'حسابي', icon: 'svg/my-account.png' }
      ]
    },
    coach: {
      brand: 'معضل Coach',
      brandLink: 'coach-home.html',
      topLinks: [
        { href: 'coach-home.html', label: 'الرئيسية', icon: 'svg/home page button.png' },
        { href: 'coach-trainees.html', label: 'المتدربين', icon: 'svg/trainee.png' },
        { href: 'coach-plans.html', label: 'الخطط', icon: 'svg/bar-chart.png' },
        { href: 'coach-progress.html', label: 'التطور', icon: 'svg/bar-chart.png' },
        { href: 'coach-messages.html', label: 'الرسائل', icon: 'svg/chat.png' },
        { href: 'coach-calendar.html', label: 'التقويم', icon: 'svg/calendar.png' },
        { href: 'announcement-inbox.html', label: 'الإعلانات', icon: 'svg/notes.png' },
        { href: 'coach-pricing.html', label: 'الأسعار', icon: 'svg/money.png' },
        { href: 'coach-myacc.html', label: 'حسابي', icon: 'svg/my-account.png' }
      ],
      bottomLinks: [
        { href: 'coach-home.html', label: 'الرئيسية', icon: 'svg/home page button.png' },
        { href: 'coach-trainees.html', label: 'المتدربين', icon: 'svg/trainee.png' },
        { href: 'coach-progress.html', label: 'التطور', icon: 'svg/bar-chart.png' },
        { href: 'coach-messages.html', label: 'الرسائل', icon: 'svg/chat.png' },
        { href: 'coach-calendar.html', label: 'التقويم', icon: 'svg/calendar.png' },
        { href: 'coach-myacc.html', label: 'حسابي', icon: 'svg/my-account.png' }
      ]
    },
    owner: {
      brand: 'معضل Owner',
      brandLink: 'owner-home.html',
      topLinks: [
        { href: 'owner-home.html', label: 'الرئيسية', icon: 'svg/home page button.png' },
        { href: 'owner-coaches.html', label: 'الكوتشز', icon: 'svg/trainee.png' },
        { href: 'owner-trainees.html', label: 'المتدربين', icon: 'svg/trainee.png' },
        { href: 'owner-financial.html', label: 'المالية', icon: 'svg/money.png' },
        { href: 'owner-pricing.html', label: 'الأسعار', icon: 'svg/money.png' },
        { href: 'owner-chat.html', label: 'الشات', icon: 'svg/chat.png' },
        { href: 'announcements-management.html', label: 'الإعلانات', icon: 'svg/notes.png' },
        { href: 'my-profile.html', label: 'حسابي', icon: 'svg/my-account.png' }
      ],
      bottomLinks: [
        { href: 'owner-home.html', label: 'الرئيسية', icon: 'svg/home page button.png' },
        { href: 'owner-coaches.html', label: 'الكوتشز', icon: 'svg/trainee.png' },
        { href: 'owner-trainees.html', label: 'المتدربين', icon: 'svg/trainee.png' },
        { href: 'owner-financial.html', label: 'المالية', icon: 'svg/money.png' },
        { href: 'my-profile.html', label: 'حسابي', icon: 'svg/my-account.png' }
      ]
    },
    super_owner: {
      brand: 'معضل Super',
      brandLink: 'super-owner-home.html',
      topLinks: [
        { href: 'super-owner-home.html', label: 'الرئيسية', icon: 'svg/home page button.png' },
        { href: 'super-owner-gyms.html', label: 'الجيمات', icon: 'svg/trainee.png' },
        { href: 'super-owner-coaches.html', label: 'الكوتشز', icon: 'svg/trainee.png' },
        { href: 'super-owner-trainees.html', label: 'المتدربين', icon: 'svg/trainee.png' },
        { href: 'super-owner-users.html', label: 'المستخدمون', icon: 'svg/trainee.png' },
        { href: 'owner-financial.html', label: 'المالية', icon: 'svg/money.png' },
        { href: 'announcements-management.html', label: 'الإعلانات', icon: 'svg/notes.png' },
        { href: 'super-owner-store.html', label: 'المتجر', icon: 'svg/package.png' },
        { href: 'my-profile.html', label: 'حسابي', icon: 'svg/my-account.png' }
      ],
      bottomLinks: [
        { href: 'super-owner-home.html', label: 'الرئيسية', icon: 'svg/home page button.png' },
        { href: 'super-owner-gyms.html', label: 'الجيمات', icon: 'svg/trainee.png' },
        { href: 'super-owner-coaches.html', label: 'الكوتشز', icon: 'svg/trainee.png' },
        { href: 'super-owner-trainees.html', label: 'المتدربين', icon: 'svg/trainee.png' },
        { href: 'super-owner-users.html', label: 'المستخدمون', icon: 'svg/trainee.png' },
        { href: 'owner-financial.html', label: 'المالية', icon: 'svg/money.png' },
        { href: 'super-owner-store.html', label: 'المتجر', icon: 'svg/package.png' },
        { href: 'my-profile.html', label: 'حسابي', icon: 'svg/my-account.png' }
      ]
    }
  };

  // ============================================
  // DETECT ROLE FROM PAGE
  // ============================================
  // The navigation must follow WHO IS LOGGED IN - not which page happens to be
  // open. Shared pages (profile, notifications, announcements) are used by every
  // role, and a page that is not named after a role (coach-form, trainee-form)
  // would otherwise fall back to the wrong menu.
  function roleFromToken() {
    try {
      const token = localStorage.getItem('token') || localStorage.getItem('m3dl_access_token');
      if (!token) return null;
      const payload = JSON.parse(atob(token.split('.')[1].replace(/-/g, '+').replace(/_/g, '/')));
      // Supabase access tokens carry role="authenticated"; the app role is in
      // user_metadata (written at signup). Reading payload.role first used to
      // win and bounce logged-in members back to a login page (flash).
      const meta = payload.user_metadata || {};
      const role = meta.role || (payload.role && payload.role !== 'authenticated' ? payload.role : null);
      if (role && NAV_CONFIG[role]) return role;
      try {
        const cached = localStorage.getItem('m3dl_user_role');
        if (cached && NAV_CONFIG[cached]) return cached;
      } catch (e) { /* ignore */ }
      return null;
    } catch (e) { return null; }
  }

  function detectRole() {
    const body = document.body;
    const pageAttr = body.getAttribute('data-m3dl-page') || '';

    // 1) Logged-in member -> always follow the account role.
    const tokenRole = roleFromToken();
    if (tokenRole) return tokenRole;

    // 2) Cached role from the last /auth/me call.
    try {
      const cached = localStorage.getItem('m3dl_user_role');
      if (cached && NAV_CONFIG[cached]) return cached;
    } catch (e) { /* ignore */ }

    // 3) No session (login / onboarding / public pages) -> follow the page.
    if (pageAttr.startsWith('super_owner') || pageAttr.startsWith('super-owner')) return 'super_owner';
    if (pageAttr.startsWith('trainee')) return 'trainee';
    if (pageAttr.startsWith('coach')) return 'coach';
    if (pageAttr.startsWith('owner')) return 'owner';

    // 4) Last resort: detect from the URL.
    const path = window.location.pathname;
    if (path.includes('super-owner') || path.includes('super_owner')) return 'super_owner';
    if (path.includes('trainee')) return 'trainee';
    if (path.includes('coach')) return 'coach';
    if (path.includes('owner')) return 'owner';

    return 'trainee';
  }

  // ============================================
  // BUILD NAVIGATION HTML
  // ============================================
  function buildNavbar(role) {
    const config = NAV_CONFIG[role] || NAV_CONFIG.trainee;
    const currentPage = window.location.pathname.split('/').pop();
    
    // Top navbar
    const topLinksHtml = config.topLinks.map(link => {
      const isActive = currentPage === link.href;
      return `<a href="${link.href}" target="_self" class="${isActive ? 'active-link' : ''}">
        <img src="${link.icon}" alt="" class="nav-icon" loading="lazy" onerror="this.style.display='none'">
        <span>${link.label}</span>
      </a>`;
    }).join('');

    // "المزيد" dropdown — secondary links (only for roles that define moreMenu)
    let moreHtml = '';
    if (config.moreMenu && config.moreMenu.length) {
      const moreActive = config.moreMenu.some(l => currentPage === l.href);
      const moreItemsHtml = config.moreMenu.map(link => {
        const isActive = currentPage === link.href;
        return `<a href="${link.href}" class="more-item${isActive ? ' active' : ''}">
          <img src="${link.icon}" alt="" loading="lazy" onerror="this.style.display='none'">
          <span>${link.label}</span>
        </a>`;
      }).join('');
      moreHtml = `
        <div class="nav-more">
          <button type="button" class="nav-more-btn${moreActive ? ' active-link' : ''}" onclick="toggleMoreNav(this)" title="صفحات إضافية" aria-haspopup="true">
            <span>المزيد</span>
            <span class="nav-more-caret" aria-hidden="true">&#9662;</span>
          </button>
          <div class="nav-more-dropdown" id="navMoreDropdown">${moreItemsHtml}</div>
        </div>
      `;
    }

    const topNavHtml = `
      <nav class="top-navbar">
        <a href="${config.brandLink}" class="navbar-brand">
          <img src="m3dl-logo.png" alt="معضل" onerror="this.style.display='none'">
          <span class="brand-text">${config.brand}</span>
        </a>
        <div class="nav-links">
          ${topLinksHtml}${moreHtml}
        </div>
        <div class="navbar-actions">
          <a href="notifications.html" class="notif-bell-btn" title="مركز الإشعارات" style="text-decoration:none;display:flex;align-items:center;justify-content:center;position:relative;line-height:1;">
            <img src="svg/bell.png" alt="Notifications" onerror="this.style.display='none'">
            <span class="notif-badge" id="notifBadge" style="display:none;">0</span>
          </a>
          <button class="theme-toggle-btn" onclick="toggleTheme()" title="الوضع الليلي">
            <img src="svg/light mode.png" alt="Light" class="theme-icon-light" draggable="false">
            <img src="svg/night-mode.png" alt="Dark" class="theme-icon-dark" draggable="false">
          </button>
        </div>

        <!-- Floating Notification Dropdown -->
        <div class="notif-overlay" id="notifOverlay" onclick="closeNotifications()"></div>
        <div class="notif-dropdown" id="notifDropdown">
          <div class="notif-dropdown-header">
            <h3>الإشعارات</h3>
            <div class="notif-dropdown-actions">
              <button class="notif-mark-read-btn" onclick="markAllNotifRead()" id="markAllReadBtn">تحديد الكل كمقروء</button>
              <button class="notif-close-btn" onclick="closeNotifications()">✕</button>
            </div>
          </div>
          <div class="notif-dropdown-list" id="notifDropdownList">
            <div class="notif-loading">جاري تحميل الإشعارات...</div>
          </div>
        </div>
      </nav>
    `;

    // Bottom nav
    const bottomLinksHtml = config.bottomLinks.map(link => {
      const isActive = currentPage === link.href;
      return `<a href="${link.href}" target="_self" class="bottom-nav-item ${isActive ? 'active' : ''}">
        <img src="${link.icon}" alt="" class="nav-icon" loading="lazy" onerror="this.style.display='none'">
        <span>${link.label}</span>
      </a>`;
    }).join('');

    // "المزيد" button on mobile bottom nav (same dropdown, positioned bottom)
    const bottomMoreHtml = (config.moreMenu && config.moreMenu.length)
      ? `<button type="button" class="bottom-nav-item nav-more-btn-bottom" onclick="toggleMoreNav(this, true)" title="صفحات إضافية">
          <span class="bottom-more-glyph" aria-hidden="true">&#8943;</span>
          <span>المزيد</span>
        </button>`
      : '';

    const bottomNavHtml = `
      <nav class="bottom-nav">
        ${bottomLinksHtml}${bottomMoreHtml}
      </nav>
    `;

    return { topNavHtml, bottomNavHtml };
  }

  // ============================================
  // THEME TOGGLE (unified with dark-mode-global.js)
  // ============================================
  function toggleTheme() {
    // Add transition class for smooth color animation
    document.body.classList.add('theme-transitioning');
    
    document.body.classList.toggle('dark-mode');
    const isDark = document.body.classList.contains('dark-mode');
    // Save in both keys for cross-compatibility — persists forever in localStorage
    localStorage.setItem('m3dl_theme', isDark ? 'dark' : 'light');
    localStorage.setItem('darkMode', isDark ? 'true' : 'false');
    
    // Trigger icon crossfade animation on the toggle button
    const btn = document.querySelector('.theme-toggle-btn');
    if (btn) {
      btn.classList.remove('animating');
      void btn.offsetWidth; // force reflow to restart animation
      btn.classList.add('animating');
    }
    
    // Sync dark-mode-global toggle elements if they exist
    document.querySelectorAll('#darkModeToggle').forEach(function(toggle) {
      toggle.checked = isDark;
    });
    var headerToggle = document.getElementById('navThemeToggle');
    if (headerToggle) {
      headerToggle.innerHTML = isDark ? '☀️' : '🌙';
    }
    
    // Remove transition class after animation completes
    setTimeout(function() {
      document.body.classList.remove('theme-transitioning');
    }, 240);
  }

  async function checkSubscriptionLimit(role) {
    if (role !== 'trainee') return;

    const currentPage = window.location.pathname.split('/').pop() || 'index.html';
    const allowedPages = [
      'payment-vodafone.html',
      'trainee-progress.html',
      'trainee-subscription.html',
      'trainee-subscription-api.html',
      'login-trainee.html',
      'index.html'
    ];

    if (allowedPages.some(page => currentPage.includes(page))) return;

    try {
      const M3DLAPI = window.M3DLAPI;
      if (!M3DLAPI || !M3DLAPI.getToken || !M3DLAPI.getToken()) return;

      const data = await M3DLAPI.fetch('/trainee/subscription');
      if (data && data.status) {
        if (!data.status.hasActiveSubscription) {
          window.location.href = 'payment-vodafone.html';
        }
      }
    } catch (e) {
      console.error('Subscription check failed:', e);
    }
  }

  // ============================================
  // FLOATING NOTIFICATION DROPDOWN
  // ============================================
  window.toggleNotifications = function() {
    var dropdown = document.getElementById('notifDropdown');
    var overlay = document.getElementById('notifOverlay');
    if (!dropdown) return;
    if (dropdown.style.display === 'flex') {
      closeNotifications();
    } else {
      dropdown.style.display = 'flex';
      if (overlay) overlay.classList.add('show');
      loadNotifDropdown();
    }
  };

  window.closeNotifications = function() {
    var dropdown = document.getElementById('notifDropdown');
    var overlay = document.getElementById('notifOverlay');
    if (dropdown) dropdown.style.display = 'none';
    if (overlay) overlay.classList.remove('show');
  };

  // ============================================
  // "المزيد" DROPDOWN (secondary nav links)
  // ============================================
  function closeMoreNav() {
    var dd = document.getElementById('navMoreDropdown');
    if (dd) dd.classList.remove('show');
  }
  window.closeMoreNav = closeMoreNav;

  function outsideMoreHandler(e) {
    document.removeEventListener('click', outsideMoreHandler);
    var dd = document.getElementById('navMoreDropdown');
    if (!dd) return;
    var insideDropdown = dd.contains(e.target);
    var onTrigger = e.target.closest && e.target.closest('.nav-more-btn, .nav-more-btn-bottom');
    if (insideDropdown || onTrigger) {
      // keep listening for the next outside click
      document.addEventListener('click', outsideMoreHandler);
    } else {
      closeMoreNav();
    }
  }

  window.toggleMoreNav = function(btn, fromBottom) {
    var dd = document.getElementById('navMoreDropdown');
    if (!dd) return;
    var wasOpen = dd.classList.contains('show');
    document.removeEventListener('click', outsideMoreHandler);
    closeMoreNav();
    if (!wasOpen) {
      dd.classList.toggle('from-bottom', !!fromBottom);
      dd.classList.add('show');
      // close when clicking anywhere outside
      document.addEventListener('click', outsideMoreHandler);
    }
  };

  async function loadNotifDropdown() {
    var listEl = document.getElementById('notifDropdownList');
    if (!listEl) return;
    try {
      var M3DLAPI = window.M3DLAPI;
      if (!M3DLAPI || !M3DLAPI.getToken || !M3DLAPI.getToken()) {
        listEl.innerHTML = '<div class="notif-empty">سجل الدخول لعرض الإشعارات</div>';
        return;
      }
      // Sprint 17.11: use the modern Notification Center source so the dropdown
      // and the navbar badge share the SAME notification data.
      var res = await M3DLAPI.fetch('/notifications?page=1&limit=20');
      var notifications = (res && res.notifications) ? res.notifications : (Array.isArray(res) ? res : []);
      if (!notifications || notifications.length === 0) {
        listEl.innerHTML = '<div class="notif-empty">لا توجد إشعارات جديدة</div>';
        return;
      }
      listEl.innerHTML = notifications.slice(0, 20).map(function(n) {
        var isRead = n.isRead;
        var timeAgo = getTimeAgo(n.createdAt);
        var typeClass = (n.title || '').includes('دفع') ? 'payment' : 
                        (n.title || '').includes('مدرب') ? 'coach' : 
                        (n.title || '').includes('alert') ? 'alert' : 'system';
        var iconMap = { payment: '<img src="svg/money.png" alt="Money" style="width:18px;height:18px;vertical-align:middle;margin-left:4px;" />', coach: '<img src="svg/my-account.png" alt="User" style="width:18px;height:18px;vertical-align:middle;margin-left:4px;" />', system: '<img src="svg/bell.png" alt="Notify" style="width:16px;height:16px;vertical-align:middle;margin-left:4px;" />', alert: '⚠️' };
        return '<div class="notif-dropdown-item ' + (isRead ? 'read' : 'unread') + '" onclick="markNotifRead(\'' + n.id + '\')">' +
          (!isRead ? '<span class="notif-dot"></span>' : '') +
          '<div class="notif-item-icon ' + typeClass + '">' + (iconMap[typeClass] || '<img src="svg/bell.png" alt="Notify" style="width:16px;height:16px;vertical-align:middle;margin-left:4px;" />') + '</div>' +
          '<div class="notif-item-content">' +
          '<div class="notif-item-title">' + (n.title || '') + '</div>' +
          '<div class="notif-item-text">' + (n.message || '') + '</div>' +
          '<div class="notif-item-time">' + timeAgo + '</div>' +
          '</div></div>';
      }).join('');
    } catch (e) {
      listEl.innerHTML = '<div class="notif-empty">تعذر تحميل الإشعارات</div>';
    }
  }

  window.markNotifRead = async function(id) {
    try {
      var M3DLAPI = window.M3DLAPI;
      if (!M3DLAPI) return;
      await M3DLAPI.fetch('/notifications/' + id + '/read', { method: 'PUT' });
      var items = document.querySelectorAll('.notif-dropdown-item');
      for (var i = 0; i < items.length; i++) {
        var attr = items[i].getAttribute('onclick');
        if (attr && attr.includes(id)) {
          items[i].classList.remove('unread');
          items[i].classList.add('read');
          var dot = items[i].querySelector('.notif-dot');
          if (dot) dot.remove();
          break;
        }
      }
      if (window.معضلNav) window.معضلNav.fetchNotifCount();
    } catch (e) { /* ignore */ }
  }

  window.markAllNotifRead = async function() {
    try {
      var M3DLAPI = window.M3DLAPI;
      if (!M3DLAPI) return;
      await M3DLAPI.fetch('/notifications/read-all', { method: 'PUT' });
      document.querySelectorAll('.notif-dropdown-item.unread').forEach(function(item) {
        item.classList.remove('unread');
        item.classList.add('read');
        var dot = item.querySelector('.notif-dot');
        if (dot) dot.remove();
      });
      if (window.معضلNav) window.معضلNav.fetchNotifCount();
    } catch (e) { /* ignore */ }
  }

  function getTimeAgo(dateStr) {
    if (!dateStr) return '';
    var now = new Date();
    var date = new Date(dateStr);
    var diff = Math.floor((now - date) / 1000);
    if (diff < 60) return 'الآن';
    if (diff < 3600) return 'منذ ' + Math.floor(diff / 60) + ' دقيقة';
    if (diff < 86400) return 'منذ ' + Math.floor(diff / 3600) + ' ساعة';
    if (diff < 604800) return 'منذ ' + Math.floor(diff / 86400) + ' يوم';
    return date.toLocaleDateString('ar-EG');
  }

  /**
   * Resolve the role of the signed-in account.
   * Order: /auth/me (the real source of truth) -> JWT -> page attribute.
   * The nav is rendered after this resolves, so a member never sees another
   * role's menu.
   */
  async function resolveRole() {
    try {
      const M3DLAPI = window.M3DLAPI;
      if (M3DLAPI && typeof M3DLAPI.fetch === 'function' && M3DLAPI.getToken && M3DLAPI.getToken()) {
        const me = await M3DLAPI.fetch('/auth/me');
        const role = me && me.user && me.user.role;
        if (role && NAV_CONFIG[role]) {
          // Cache it so the next page load is instant.
          try { localStorage.setItem('m3dl_user_role', role); } catch (e) { /* ignore */ }
          return role;
        }
      }
    } catch (e) { /* fall through to the cached/JWT role */ }

    const cachedRole = (() => {
      try { return localStorage.getItem('m3dl_user_role'); } catch (e) { return null; }
    })();
    if (cachedRole && NAV_CONFIG[cachedRole]) return cachedRole;

    return detectRole();
  }

  // ============================================
  // INIT
  // ============================================
  async function init() {
    // Role-based theming (fast path): paint the accent from the cached role
    // instantly, then refine once the authoritative role resolves below.
    try {
      var cachedRole = localStorage.getItem('m3dl_user_role');
      if (cachedRole && NAV_CONFIG[cachedRole]) {
        document.body.setAttribute('data-role', cachedRole);
      }
    } catch (e) { /* ignore */ }

    // The role comes from the account (API), so the menu always matches the
    // person who is signed in - not the page that happens to be open.
    const role = await resolveRole();
    // Expose the role to CSS so [data-role="..."] accent tokens activate.
    try {
      if (role && NAV_CONFIG[role]) document.body.setAttribute('data-role', role);
    } catch (e) { /* ignore */ }
    checkSubscriptionLimit(role);
    const { topNavHtml, bottomNavHtml } = buildNavbar(role);

    // Insert top navbar at the beginning of body
    const firstChild = document.body.firstChild;
    const topNavWrapper = document.createElement('div');
    topNavWrapper.innerHTML = topNavHtml;
    document.body.insertBefore(topNavWrapper.firstElementChild, firstChild);

    // Insert bottom nav at the end of body
    const bottomNavWrapper = document.createElement('div');
    bottomNavWrapper.innerHTML = bottomNavHtml;
    document.body.appendChild(bottomNavWrapper.firstElementChild);

    // Restore theme (check both keys for cross-compatibility)
    const savedTheme = localStorage.getItem('m3dl_theme');
    const savedDarkMode = localStorage.getItem('darkMode');
    if (savedTheme === 'dark' || savedDarkMode === 'true') {
      document.body.classList.add('dark-mode');
      // Ensure both keys are set consistently
      localStorage.setItem('m3dl_theme', 'dark');
      localStorage.setItem('darkMode', 'true');
    }
    
    // Fetch notification count
    fetchNotifCount();
  }

  // ============================================
  // NOTIFICATION COUNT
  // ============================================
  async function fetchNotifCount() {
    try {
      const M3DLAPI = window.M3DLAPI;
      if (!M3DLAPI || !M3DLAPI.getToken || !M3DLAPI.getToken()) return;
      
      // Sprint 17.10.2: use the Sprint 17.9 Notification Center unread count
      // so the navbar bell and Notification Center share the SAME source.
      const res = await M3DLAPI.fetch('/notifications/unread-count');
      const count = res?.count || res?.unread || 0;
      const badge = document.getElementById('notifBadge');
      if (badge) {
        if (count > 0) {
          badge.textContent = count > 99 ? '99+' : count;
          badge.style.display = 'flex';
        } else {
          badge.style.display = 'none';
        }
      }
    } catch (e) {
      // Silently fail - backend may not be running
    }
  }

  // ============================================
  // EXPOSE GLOBALLY
  // ============================================
  window.toggleTheme = toggleTheme;
  window.معضلNav = { init, detectRole, fetchNotifCount };

  // Wire the next-gen theme engine (light/dark/system + circular reveal toggle).
  // Injected once, centrally, so all pages that load navigation.js get it.
  // Runs AFTER window.toggleTheme is defined above, so the engine can wrap it.
  try {
    if (!document.querySelector('script[data-m3dl-theme-engine]') && !window.__m3dlThemeEngineLoaded) {
      window.__m3dlThemeEngineLoaded = true;
      var themeEngineScript = document.createElement('script');
      themeEngineScript.src = 'theme-engine.js'; // all pages live at www/ root
      themeEngineScript.setAttribute('data-m3dl-theme-engine', '1');
      document.head.appendChild(themeEngineScript);
    }
  } catch (e) { /* theme engine is optional — app works without it */ }

  // Run on DOM ready
  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', init);
  } else {
    init();
  }
})();