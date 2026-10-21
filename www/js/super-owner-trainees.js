/**
 * Super Owner Trainees Module (Sprint 17.3)
 * Separate from dashboard-bindings.js
 */
(function () {
  const API = () => window.M3DLAPI;

  const safeFetch = async (path, options = {}) => {
    const res = await window.M3DLAPI.fetch(path, options);
    if (res && res.success === false) throw res;
    return res;
  };

  function showToast(message, type) {
    const container = document.getElementById('toastContainer');
    if (!container) return;
    const toast = document.createElement('div');
    toast.className = 'toast ' + (type || 'info');
    toast.innerHTML = '<span>' + message + '</span><button class="toast-close" onclick="this.parentElement.remove()">x</button>';
    container.appendChild(toast);
    setTimeout(function () { toast.remove(); }, 4000);
  }

  const state = {
    page: 1,
    limit: 20,
    search: '',
    gender: '',
    ageMin: '',
    ageMax: '',
    subscriptionStatus: '',
    coachAssigned: '',
    activeFilter: 'all',
    totalPages: 1,
    total: 0,
  };

  function getParams() {
    const s = state;
    const params = { page: s.page, limit: s.limit };
    if (s.search) params.search = s.search;
    if (s.gender) params.gender = s.gender;
    if (s.ageMin) params.ageMin = s.ageMin;
    if (s.ageMax) params.ageMax = s.ageMax;
    if (s.subscriptionStatus) params.subscriptionStatus = s.subscriptionStatus;
    if (s.coachAssigned) params.coachAssigned = s.coachAssigned;
    return params;
  }

  async function loadDashboardCards() {
    try {
      const data = await safeFetch('/owner/trainees/dashboard');
      const cards = data.cards || {};
      const container = document.getElementById('dashboardCards');
      if (!container) return;

      const defs = [
        { key: 'totalTrainees', label: 'إجمالي المتدربين' },
        { key: 'activeTrainees', label: 'نشط' },
        { key: 'frozenSubscriptions', label: 'مجمّد' },
        { key: 'expiringSubscriptions', label: 'سينتهي قريباً' },
        { key: 'newThisMonth', label: 'جديد هذا الشهر' },
        { key: 'withoutCoach', label: 'بدون مدرب' },
      ];

      container.innerHTML = defs.map(d => `
        <div class="trainee-dash-card" onclick="filterByCard('${d.key}')">
          <div class="card-value">${cards[d.key] ?? 0}</div>
          <div class="card-label">${d.label}</div>
        </div>
      `).join('');
    } catch (err) {
      console.error('Dashboard cards error:', err);
    }
  }

  window.filterByCard = function (key) {
    const map = {
      totalTrainees: 'all',
      activeTrainees: 'active',
      frozenSubscriptions: 'frozen',
      expiringSubscriptions: 'expiring',
      newThisMonth: 'new_this_month',
      withoutCoach: 'no_coach',
    };
    const filter = map[key] || 'all';
    state.activeFilter = filter;
    state.page = 1;

    document.querySelectorAll('.trainee-chip').forEach(ch => ch.classList.toggle('active', ch.dataset.filter === filter));

    const subMap = { active: 'active', frozen: 'frozen', expiring: 'expiring' };
    state.subscriptionStatus = subMap[filter] || '';
    state.coachAssigned = filter === 'no_coach' ? 'no' : '';
    if (filter === 'new_this_month' || filter === 'all') {
      state.subscriptionStatus = '';
      state.coachAssigned = '';
    }

    const subEl = document.getElementById('filterSubscription');
    const coachEl = document.getElementById('filterCoach');
    if (subEl) subEl.value = state.subscriptionStatus;
    if (coachEl) coachEl.value = state.coachAssigned;

    loadList();
  };

  async function loadList() {
    const grid = document.getElementById('traineesGrid');
    if (!grid) return;

    grid.innerHTML = Array(3).fill(0).map(() => `
      <div class="skeleton-card"><div class="skeleton-pulse skeleton-avatar" style="margin-bottom:12px;"></div><div class="skeleton-pulse skeleton-line"></div><div class="skeleton-pulse skeleton-line"></div><div class="skeleton-pulse skeleton-line-sm"></div></div>
    `).join('');

    try {
      const qs = new URLSearchParams(getParams()).toString();
      const data = await safeFetch('/owner/trainees/list?' + qs);

      const trainees = Array.isArray(data) ? data : [];
      const pagination = data.pagination || {};
      state.total = pagination.total || trainees.length;
      state.totalPages = pagination.pages || 1;

      const countEl = document.getElementById('traineesTotalCount');
      if (countEl) countEl.textContent = state.total + ' متدرب';

      updatePagination();

      if (trainees.length === 0) {
        grid.innerHTML = '<div class="trainee-empty"><h3>لا يوجد متدربين</h3><p>لم يتم العثور على متدربين.</p></div>';
        return;
      }

      grid.innerHTML = trainees.map(t => {
        const initial = (t.name || '?')[0];
        const statusClass = {
          active: 'sub-active',
          expired: 'sub-expired',
          frozen: 'sub-frozen',
          suspended: 'sub-suspended',
          no_subscription: 'sub-none',
        }[t.subscriptionStatus] || 'sub-none';

        const statusLabel = {
          active: 'نشط',
          expired: 'منتهي',
          frozen: 'مجمّد',
          suspended: 'موقوف',
          no_subscription: 'بدون اشتراك',
        }[t.subscriptionStatus] || '--';

        const goalMap = { muscle: 'بناء عضلات', fat_loss: 'خسارة دهون', strength: 'قوة', fitness: 'لياقة' };
        const goal = goalMap[t.goal] || t.goal || '';

        const stats = [];
        if (t.age) stats.push('<span class="trainee-stat-badge">' + t.age + ' سنة</span>');
        if (t.weightKg) stats.push('<span class="trainee-stat-badge">' + t.weightKg + ' كجم</span>');
        if (t.heightCm) stats.push('<span class="trainee-stat-badge">' + t.heightCm + ' سم</span>');
        if (goal) stats.push('<span class="trainee-stat-badge">' + goal + '</span>');
        if (t.coachName) stats.push('<span class="trainee-stat-badge">مدرب: ' + t.coachName + '</span>');
        if (t.packageName) stats.push('<span class="trainee-stat-badge">' + t.packageName + '</span>');

        // Super owner extra info: Gym, Owner, Type
        const extraInfo = '<div style="font-size:0.7rem;color:var(--text-secondary);margin-bottom:8px;">'
          + '<span>' + (t.gymName || '--') + '</span>'
          + (t.ownerName ? '<span style="margin-right:8px;">| ' + t.ownerName + '</span>' : '')
          + (t.traineeType ? '<span class="super-owner-tag" style="margin-right:8px;">' + t.traineeType + '</span>' : '')
          + '</div>';

        const isActive = t.subscriptionStatus === 'active';
        const isFrozen = t.subscriptionStatus === 'frozen';
        const isSuspended = t.subscriptionStatus === 'suspended';

        return '<div class="trainee-card">'
          + '<div class="trainee-card-header">'
          + '<div class="trainee-card-avatar">' + initial + '</div>'
          + '<div class="trainee-card-info">'
          + '<h3>' + t.name + '</h3>'
          + '<p>' + (t.email || '') + (t.phone ? ' | ' + t.phone : '') + '</p>'
          + '</div></div>'
          + extraInfo
          + '<div class="trainee-card-stats">'
          + '<span class="trainee-stat-badge ' + statusClass + '">' + statusLabel + '</span>'
          + stats.join('')
          + '</div>'
          + '<div class="trainee-card-actions">'
          + '<a href="trainee-profile.html?id=' + t.userId + '" class="btn btn-view">عرض</a>'
          + '<a href="trainee-form.html?userId=' + t.userId + '" class="btn btn-edit">تعديل</a>'
          + (isActive ? '<button class="btn btn-freeze" onclick="freezeTrainee(\'' + t.userId + '\')">تجميد</button>' : '')
          + (isFrozen ? '<button class="btn btn-unfreeze" onclick="unfreezeTrainee(\'' + t.userId + '\')">إلغاء التجميد</button>' : '')
          + '<button class="btn btn-coach" onclick="assignCoach(\'' + t.userId + '\')">مدرب</button>'
          + '<button class="btn btn-renew" onclick="renewTrainee(\'' + t.userId + '\')">تجديد</button>'
          + (isSuspended ? '<button class="btn btn-restore" onclick="restoreTrainee(\'' + t.userId + '\')">استعادة</button>' : '<button class="btn btn-suspend" onclick="suspendTrainee(\'' + t.userId + '\')">إيقاف</button>')
          + '<button class="btn btn-delete" onclick="softDeleteTrainee(\'' + t.userId + '\')">حذف</button>'
          + '<button class="btn btn-chat" onclick="openChat(\'' + t.userId + '\')">محادثة</button>'
          + '<button class="btn btn-edit" onclick="resetTraineePassword(\'' + (t.email || '') + '\')">كلمة سر</button>'
          + '</div></div>';
      }).join('');
    } catch (err) {
      console.error('List error:', err);
      grid.innerHTML = '<div class="trainee-empty"><h3>حدث خطأ</h3><p>تعذر تحميل القائمة.</p></div>';
    }
  }

  function updatePagination() {
    const prev = document.getElementById('prevPage');
    const next = document.getElementById('nextPage');
    const info = document.getElementById('pageInfo');
    if (!prev || !next || !info) return;
    prev.disabled = state.page <= 1;
    next.disabled = state.page >= state.totalPages;
    info.textContent = 'الصفحة ' + state.page + ' من ' + state.totalPages;
  }

  window.goToPage = function (p) {
    state.page = Math.max(1, Math.min(p, state.totalPages));
    loadList();
  };

  window.freezeTrainee = async function (userId) {
    const reason = prompt('سبب التجميد:');
    if (reason === null) return;
    try {
      await safeFetch('/owner/trainees/' + userId + '/freeze', { method: 'POST', body: JSON.stringify({ reason: reason || '' }) });
      showToast('تم تجميد الاشتراك', 'success');
      loadList();
    } catch (err) { showToast(err.message || 'فشل التجميد', 'error'); }
  };

  window.unfreezeTrainee = async function (userId) {
    if (!confirm('إلغاء تجميد الاشتراك؟')) return;
    try {
      await safeFetch('/owner/trainees/' + userId + '/unfreeze', { method: 'POST' });
      showToast('تم إلغاء التجميد', 'success');
      loadList();
    } catch (err) { showToast(err.message || 'فشل', 'error'); }
  };

  window.resetTraineePassword = async function (email) {
    if (!email) { showToast('مفيش بريد إلكتروني للمستخدم ده', 'error'); return; }
    const custom = prompt('كلمة السر الجديدة (اتركها فاضية عشان نولّد واحدة):');
    if (custom === null) return;
    try {
      const res = await safeFetch('/admin/users/reset-password', {
        method: 'POST',
        body: JSON.stringify(custom.trim() ? { email: email, password: custom.trim() } : { email: email }),
      });
      const pw = (res && res.data && res.data.temporaryPassword) || '';
      alert('كلمة السر الجديدة لـ ' + email + ':\n\n' + pw + '\n\nابعتلها للمستخدم — ويفضّل يغيّرها أول ما يدخل.');
      showToast('تم تغيير كلمة المرور', 'success');
    } catch (err) {
      showToast((err && err.message) || 'فشل تغيير كلمة المرور', 'error');
    }
  };

  window.assignCoach = async function (userId) {
    const coachId = prompt('معرف المدرب (Coach Profile ID):');
    if (!coachId) return;
    try {
      await safeFetch('/owner/trainees/' + userId + '/coach', { method: 'PUT', body: JSON.stringify({ coachId }) });
      showToast('تم تعيين المدرب', 'success');
      loadList();
    } catch (err) { showToast(err.message || 'فشل', 'error'); }
  };

  window.renewTrainee = async function (userId) {
    const packageId = prompt('معرف الباقة (Package ID):');
    if (!packageId) return;
    try {
      await safeFetch('/owner/trainees/' + userId + '/renew', { method: 'POST', body: JSON.stringify({ packageId }) });
      showToast('تم تجديد الاشتراك', 'success');
      loadList();
    } catch (err) { showToast(err.message || 'فشل', 'error'); }
  };

  window.suspendTrainee = async function (userId) {
    if (!confirm('إيقاف المتدرب؟')) return;
    try {
      await safeFetch('/owner/trainees/' + userId + '/suspend', { method: 'POST' });
      showToast('تم الإيقاف', 'success');
      loadList();
    } catch (err) { showToast(err.message || 'فشل', 'error'); }
  };

  window.restoreTrainee = async function (userId) {
    if (!confirm('استعادة المتدرب؟')) return;
    try {
      await safeFetch('/owner/trainees/' + userId + '/restore', { method: 'POST' });
      showToast('تمت الاستعادة', 'success');
      loadList();
    } catch (err) { showToast(err.message || 'فشل', 'error'); }
  };

  window.softDeleteTrainee = async function (userId) {
    if (!confirm('إزالة المتدرب من الجيم؟ (لن يتم حذف الحساب نهائياً)')) return;
    try {
      await safeFetch('/owner/trainees/' + userId + '/soft-delete', { method: 'POST' });
      showToast('تمت الإزالة', 'success');
      loadList();
    } catch (err) { showToast(err.message || 'فشل', 'error'); }
  };

  window.openChat = function (userId) {
    window.open('owner-chat.html?userId=' + userId, '_blank');
  };

  function init() {
    if (!API().requireAuth('super_owner')) return;

    loadDashboardCards();
    loadList();

    const searchInput = document.getElementById('traineeSearch');
    if (searchInput) {
      let timer;
      searchInput.addEventListener('input', function () {
        clearTimeout(timer);
        timer = setTimeout(function () {
          state.search = searchInput.value;
          state.page = 1;
          loadList();
        }, 400);
      });
    }

    ['filterGender', 'filterAgeMin', 'filterAgeMax', 'filterSubscription', 'filterCoach'].forEach(function (id) {
      var el = document.getElementById(id);
      if (el) {
        el.addEventListener('change', function () {
          state.gender = document.getElementById('filterGender')?.value || '';
          state.ageMin = document.getElementById('filterAgeMin')?.value || '';
          state.ageMax = document.getElementById('filterAgeMax')?.value || '';
          state.subscriptionStatus = document.getElementById('filterSubscription')?.value || '';
          state.coachAssigned = document.getElementById('filterCoach')?.value || '';
          state.page = 1;
          loadList();
        });
      }
    });

    document.querySelectorAll('.trainee-chip').forEach(function (chip) {
      chip.addEventListener('click', function () {
        document.querySelectorAll('.trainee-chip').forEach(function (c) { c.classList.remove('active'); });
        chip.classList.add('active');
        var filter = chip.dataset.filter;
        state.activeFilter = filter;
        state.page = 1;

        var subMap = { active: 'active', frozen: 'frozen', expiring: 'expiring' };
        state.subscriptionStatus = subMap[filter] || '';
        state.coachAssigned = filter === 'no_coach' ? 'no' : '';
        if (filter === 'new_this_month' || filter === 'all') {
          state.subscriptionStatus = '';
          state.coachAssigned = '';
        }

        var subEl = document.getElementById('filterSubscription');
        var coachEl = document.getElementById('filterCoach');
        if (subEl) subEl.value = state.subscriptionStatus;
        if (coachEl) coachEl.value = state.coachAssigned;

        loadList();
      });
    });

    var prevBtn = document.getElementById('prevPage');
    var nextBtn = document.getElementById('nextPage');
    if (prevBtn) prevBtn.addEventListener('click', function () { goToPage(state.page - 1); });
    if (nextBtn) nextBtn.addEventListener('click', function () { goToPage(state.page + 1); });
  }

  document.addEventListener('DOMContentLoaded', function () {
    if (document.body.getAttribute('data-m3dl-page') === 'super-owner-trainees') {
      init().catch(function (err) { console.error('Super owner trainees init error:', err); });
    }
  });
})();