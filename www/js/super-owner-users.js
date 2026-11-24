/**
 * super-owner-users.html — direct account creation + per-user prices.
 *
 * POST   /super-owner/users                  create (email/password/two-part name
 *                                            + optional trainee gift: package,
 *                                            duration, coach, personal price)
 * GET    /super-owner/user-search            paginated user list
 * GET    /super-owner/users/:id/prices       read one user's personal prices
 * PUT    /super-owner/users/:id/prices       replace them ({packageId: price})
 * GET    /super-owner/coaches                coach dropdown
 * GET    /packages?all=1                     package dropdown (incl. inactive)
 */
(function () {
  'use strict';

  if (!window.M3DLAPI || !M3DLAPI.requireAuth('super_owner')) return;

  const api = M3DLAPI;
  const state = { page: 1, limit: 24, search: '', totalPages: 1, total: 0 };
  let packagesCache = null;
  let coachesCache = null;

  const ROLE_LABELS = { trainee: 'متدرب', coach: 'كابتن', owner: 'مالك جيم', super_owner: 'سوبر أوفر' };

  // ---------- helpers ----------
  function showToast(message, type) {
    const container = document.getElementById('toastContainer');
    if (!container) return;
    const toast = document.createElement('div');
    toast.className = 'toast ' + (type || 'info');
    toast.innerHTML = '<span>' + message + '</span><button class="toast-close" onclick="this.parentElement.remove()">✕</button>';
    container.appendChild(toast);
    setTimeout(function () { toast.remove(); }, 4000);
  }
  window.showToast = showToast;

  function escapeHtml(s) {
    return String(s == null ? '' : s)
      .replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;').replace(/'/g, '&#39;');
  }

  window.openModal = function (id) {
    const el = document.getElementById(id);
    if (!el) return;
    el.classList.add('show');
    document.body.style.overflow = 'hidden';
  };
  window.closeModal = function (id) {
    const el = document.getElementById(id);
    if (!el) return;
    el.classList.remove('show');
    document.body.style.overflow = '';
  };
  // backdrop + ESC close
  document.addEventListener('click', function (e) {
    if (e.target && e.target.classList && e.target.classList.contains('owner-modal')) closeModal(e.target.id);
  });
  document.addEventListener('keydown', function (e) {
    if (e.key === 'Escape') document.querySelectorAll('.owner-modal.show').forEach(function (m) { closeModal(m.id); });
  });

  async function call(path, options) {
    return api.fetch(path, options);
  }

  // ---------- user list ----------
  async function loadUsers() {
    const grid = document.getElementById('usersGrid');
    const empty = document.getElementById('usersEmpty');
    try {
      const params = new URLSearchParams({ page: String(state.page), limit: String(state.limit) });
      if (state.search) params.set('search', state.search);
      const users = (await call('/super-owner/user-search?' + params.toString())) || [];
      const list = Array.isArray(users) ? users : (users.data || []);
      const pagination = (users && users.pagination) || null;
      state.totalPages = pagination && pagination.total != null
        ? Math.max(1, Math.ceil(pagination.total / state.limit))
        : (list.length < state.limit ? state.page : state.page + 1);
      state.total = pagination && pagination.total != null ? pagination.total : list.length;

      if (!list.length) {
        grid.innerHTML = '';
        empty.style.display = '';
        document.getElementById('pager').style.display = 'none';
        return;
      }
      empty.style.display = 'none';

      grid.innerHTML = list.map(function (u) {
        const role = u.role || 'trainee';
        return '<div class="user-card">' +
          '<div class="u-name">' + escapeHtml(u.name || '—') + '</div>' +
          '<div class="u-email">' + escapeHtml(u.email || '') + '</div>' +
          '<div class="u-meta">' +
            '<span class="role-chip ' + escapeHtml(role) + '">' + (ROLE_LABELS[role] || role) + '</span>' +
            '<span style="font-size:.72rem;color:var(--text-muted);">' +
              (u.lastLoginAt ? 'آخر دخول: ' + new Date(u.lastLoginAt).toLocaleDateString('ar-EG') : 'لم يدخل بعد') +
            '</span>' +
          '</div>' +
          '<div class="u-actions">' +
            '<button type="button" data-prices="' + escapeHtml(u.id) + '" data-name="' + escapeHtml(u.name || '') + '">الأسعار</button>' +
          '</div>' +
        '</div>';
      }).join('');

      grid.querySelectorAll('[data-prices]').forEach(function (btn) {
        btn.addEventListener('click', function () { openPricesModal(btn.dataset.prices, btn.dataset.name); });
      });

      const pager = document.getElementById('pager');
      pager.style.display = state.totalPages > 1 ? 'flex' : 'none';
      document.getElementById('pageInfo').textContent = 'صفحة ' + state.page + ' من ' + state.totalPages;
      document.getElementById('prevPage').disabled = state.page <= 1;
      document.getElementById('nextPage').disabled = state.page >= state.totalPages;
    } catch (e) {
      grid.innerHTML = '';
      empty.style.display = '';
      showToast('تعذّر تحميل المستخدمين: ' + (e.message || 'خطأ'), 'error');
    }
  }

  let searchTimer = null;
  window.onSearchInput = function () {
    clearTimeout(searchTimer);
    searchTimer = setTimeout(function () {
      state.search = document.getElementById('userSearch').value.trim();
      state.page = 1;
      loadUsers();
    }, 350);
  };

  window.changePage = function (delta) {
    const next = state.page + delta;
    if (next < 1 || next > state.totalPages) return;
    state.page = next;
    loadUsers();
  };

  // ---------- create user ----------
  async function ensureDropdowns() {
    if (!packagesCache) {
      try { packagesCache = (await call('/packages?all=1')) || []; }
      catch (e) { packagesCache = []; showToast('تعذّر تحميل الباقات', 'error'); }
      const sel = document.getElementById('packageSelect');
      sel.innerHTML = '<option value="">بدون باقة</option>' + packagesCache.map(function (p) {
        return '<option value="' + escapeHtml(p.id) + '">' + escapeHtml(p.nameAr || p.name) + ' — ' + p.price + ' ج.م / ' + (p.months || 1) + ' شهر</option>';
      }).join('');
    }
    if (!coachesCache) {
      try { coachesCache = (await call('/super-owner/coaches')) || []; }
      catch (e) { coachesCache = []; }
      const sel = document.getElementById('coachSelect');
      sel.innerHTML = '<option value="">بدون كوتش</option>' + coachesCache.map(function (c) {
        return '<option value="' + escapeHtml(c.id) + '">' + escapeHtml(c.name) + '</option>';
      }).join('');
    }
  }

  window.openCreateModal = async function () {
    const form = document.getElementById('userForm');
    form.reset();
    toggleGiftFields();
    openModal('userModal');
    await ensureDropdowns();
  };

  window.toggleGiftFields = function () {
    const role = document.getElementById('roleSelect').value;
    document.getElementById('giftFields').style.display = role === 'trainee' ? '' : 'none';
  };

  window.syncDuration = function () {
    const pkgId = document.getElementById('packageSelect').value;
    const dur = document.getElementById('durationInput');
    if (!pkgId) { dur.value = ''; return; }
    const pkg = (packagesCache || []).find(function (p) { return p.id === pkgId; });
    if (pkg) dur.value = String((pkg.months || 1) * 30);
  };

  window.submitCreate = async function (e) {
    e.preventDefault();
    const form = document.getElementById('userForm');
    const data = Object.fromEntries(new FormData(form).entries());
    const btn = document.getElementById('createUserBtn');
    btn.disabled = true;
    btn.textContent = 'جاري الإنشاء...';
    try {
      const payload = {
        email: data.email,
        password: data.password,
        firstName: data.firstName,
        lastName: data.lastName,
        role: data.role,
      };
      if (data.role === 'trainee') {
        if (data.packageId) payload.packageId = data.packageId;
        if (data.durationDays) payload.durationDays = Number(data.durationDays);
        if (data.coachUserId) payload.coachUserId = data.coachUserId;
        if (data.price !== '' && data.price != null) payload.price = Number(data.price);
      }
      const res = await call('/super-owner/users', {
        method: 'POST',
        body: JSON.stringify(payload),
      });
      closeModal('userModal');
      showToast('تم إنشاء الحساب: ' + ((res && res.name) || data.email), 'success');
      if (res && res.giftPending) {
        setTimeout(function () { showToast('هيظهرله رسالة الترحيب أول ما يفتح حسابه', 'info'); }, 600);
      }
      state.page = 1;
      loadUsers();
    } catch (err) {
      const msg = (err && err.message) || 'تعذّر إنشاء الحساب';
      showToast(msg, 'error');
    } finally {
      btn.disabled = false;
      btn.textContent = 'إنشاء الحساب';
    }
  };

  // ---------- per-user prices ----------
  window.openPricesModal = async function (userId, userName) {
    document.getElementById('pricesUserId').value = userId;
    document.getElementById('pricesModalTitle').textContent = 'أسعار: ' + (userName || 'المستخدم');
    const grid = document.getElementById('pricesGrid');
    grid.innerHTML = '<p style="color:var(--text-muted);">جاري التحميل...</p>';
    openModal('pricesModal');
    try {
      if (!packagesCache) await ensureDropdowns();
      const active = (packagesCache || []).filter(function (p) { return p.isActive !== false; });
      const current = await call('/super-owner/users/' + userId + '/prices');
      const prices = (current && current.customPrices) || {};
      if (!active.length) {
        grid.innerHTML = '<p style="color:var(--text-muted);">مفيش باقات بعد.</p>';
        return;
      }
      grid.innerHTML = active.map(function (p) {
        const val = prices[p.id] != null ? prices[p.id] : '';
        return '<div class="price-row">' +
          '<label>' + escapeHtml(p.nameAr || p.name) + ' <span style="color:var(--text-muted);font-weight:400;">(' + p.price + ' ج.م العام)</span></label>' +
          '<input type="number" min="0" step="1" data-pkg="' + escapeHtml(p.id) + '" value="' + escapeHtml(String(val)) + '" placeholder="العام" dir="ltr" />' +
        '</div>';
      }).join('');
    } catch (e) {
      grid.innerHTML = '<p style="color:var(--danger);">تعذّر تحميل الأسعار: ' + escapeHtml(e.message || '') + '</p>';
    }
  };

  window.submitPrices = async function (e) {
    e.preventDefault();
    const userId = document.getElementById('pricesUserId').value;
    const btn = document.getElementById('savePricesBtn');
    const custom = {};
    document.querySelectorAll('#pricesGrid input[data-pkg]').forEach(function (inp) {
      if (inp.value !== '') custom[inp.dataset.pkg] = Number(inp.value);
    });
    btn.disabled = true;
    try {
      await call('/super-owner/users/' + userId + '/prices', {
        method: 'PUT',
        body: JSON.stringify({ customPrices: custom }),
      });
      closeModal('pricesModal');
      showToast(Object.keys(custom).length ? 'تم حفظ الأسعار الخاصة' : 'تم رجوع المستخدم للأسعار العامة', 'success');
    } catch (err) {
      showToast((err && err.message) || 'تعذّر الحفظ', 'error');
    } finally {
      btn.disabled = false;
    }
  };

  // ---------- init ----------
  loadUsers();
})();
