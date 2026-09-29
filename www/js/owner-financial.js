/**
 * Owner Financial Dashboard — M3DL www
 * Sprint 17.6.1: Enhanced with animated charts, query params, improved modal, UX polish.
 *
 * Dependencies (loaded before this script):
 *   js/api-config.js
 *   js/m3dl-api.js
 *   js/owner-financial-api.js  ← financial API methods
 *   js/financial-charts.js     ← canvas chart functions
 *   js/navigation.js
 *
 * Exposes on window:
 *   loadOwnerFinancialDashboard()
 *   loadOwnerFinancialTransactions(page)
 *   setDateRange(range, btn)
 *   applyCustomDateRange()
 *   openTransactionModal(transactionId)
 */
(function () {
  // =============================================
  // UTILITIES
  // =============================================
  function formatCurrency(amount) {
    const num = typeof amount === 'number' ? amount : 0;
    return num.toLocaleString('ar-EG', {
      minimumFractionDigits: 0,
      maximumFractionDigits: 0,
    }) + ' ج.م';
  }

  function formatDate(dateStr) {
    if (!dateStr) return '—';
    const d = new Date(dateStr);
    return d.toLocaleDateString('ar-EG', {
      year: 'numeric',
      month: 'long',
      day: 'numeric',
    });
  }

  function formatDateTime(dateStr) {
    if (!dateStr) return '—';
    const d = new Date(dateStr);
    return d.toLocaleDateString('ar-EG', {
      year: 'numeric',
      month: 'long',
      day: 'numeric',
      hour: '2-digit',
      minute: '2-digit',
    });
  }

  function escapeHtml(str) {
    const div = document.createElement('div');
    div.textContent = str || '';
    return div.innerHTML;
  }

  function truncateId(id) {
    if (!id) return '—';
    return id.length > 8 ? id.slice(0, 8) + '...' : id;
  }

  function getCategoryLabel(category) {
    const labels = {
      'gym_membership': 'اشتراك صالة',
      'digital_service': 'خدمة رقمية',
      'other': 'أخرى',
    };
    return labels[category] || category || '—';
  }

  function isSuperOwner() {
    try {
      const user = JSON.parse(localStorage.getItem('m3dl_user') || sessionStorage.getItem('m3dl_user') || '{}');
      return user.role === 'super_owner';
    } catch {
      return false;
    }
  }

  // =============================================
  // DATE RANGE STATE
  // =============================================
  window.__dateRange = { from: '', to: '' };

  // Read initial range from URL query params
  (function initFromQueryParams() {
    const params = new URLSearchParams(window.location.search);
    const from = params.get('from');
    const to = params.get('to');
    if (from && to) {
      window.__dateRange.from = from;
      window.__dateRange.to = to;
      // Set the date inputs
      const fromInput = document.getElementById('ofDateFrom');
      const toInput = document.getElementById('ofDateTo');
      if (fromInput) fromInput.value = from;
      if (toInput) toInput.value = to;
      // Clear active preset
      document.querySelectorAll('.of-date-btn').forEach(b => b.classList.remove('active'));
    } else {
      // Default to this month
      const now = new Date();
      window.__dateRange.from = new Date(now.getFullYear(), now.getMonth(), 1)
        .toISOString().split('T')[0];
      window.__dateRange.to = now.toISOString().split('T')[0];
    }
  })();

  /**
   * Update URL query params without page reload
   */
  function updateQueryParams() {
    const url = new URL(window.location);
    if (window.__dateRange.from) {
      url.searchParams.set('from', window.__dateRange.from);
    } else {
      url.searchParams.delete('from');
    }
    if (window.__dateRange.to) {
      url.searchParams.set('to', window.__dateRange.to);
    } else {
      url.searchParams.delete('to');
    }
    window.history.replaceState({}, '', url);
  }

  window.setDateRange = function (range, btn) {
    const now = new Date();
    let from, to;

    switch (range) {
      case 'today':
        from = new Date(now.getFullYear(), now.getMonth(), now.getDate());
        to = new Date(from);
        break;
      case 'last7':
        from = new Date(now.getTime() - 7 * 86400000);
        to = now;
        break;
      case 'lastMonth':
        from = new Date(now.getFullYear(), now.getMonth() - 1, 1);
        to = new Date(now.getFullYear(), now.getMonth(), 0, 23, 59, 59);
        break;
      case 'quarter': {
        const qStart = Math.floor(now.getMonth() / 3) * 3;
        from = new Date(now.getFullYear(), qStart, 1);
        to = now;
        break;
      }
      case 'thisYear':
        from = new Date(now.getFullYear(), 0, 1);
        to = now;
        break;
      default: // thisMonth
        from = new Date(now.getFullYear(), now.getMonth(), 1);
        to = now;
        break;
    }

    window.__dateRange.from = from.toISOString().split('T')[0];
    window.__dateRange.to = to.toISOString().split('T')[0];

    // Update date inputs
    const fromInput = document.getElementById('ofDateFrom');
    const toInput = document.getElementById('ofDateTo');
    if (fromInput) fromInput.value = window.__dateRange.from;
    if (toInput) toInput.value = window.__dateRange.to;

    document.querySelectorAll('.of-date-btn').forEach(b => b.classList.remove('active'));
    if (btn) btn.classList.add('active');

    updateQueryParams();
    window.loadOwnerFinancialDashboard();
  };

  window.applyCustomDateRange = function () {
    const from = document.getElementById('ofDateFrom')?.value;
    const to = document.getElementById('ofDateTo')?.value;
    if (!from || !to) return;
    window.__dateRange.from = from;
    window.__dateRange.to = to;
    document.querySelectorAll('.of-date-btn').forEach(b => b.classList.remove('active'));
    updateQueryParams();
    window.loadOwnerFinancialDashboard();
  };

  // =============================================
  // CHARTS
  // =============================================
  function renderCharts(d) {
    // Line chart — monthly revenue trend (animated)
    const lineCanvas = document.getElementById('ofLineChart');
    if (lineCanvas && d.monthlyTrend && typeof window.drawAnimatedLineChart === 'function') {
      window.drawAnimatedLineChart(lineCanvas, d.monthlyTrend.map(t => ({
        month: t.month,
        revenue: t.revenue || 0,
      })));
    } else if (lineCanvas && d.monthlyTrend && typeof window.drawLineChart === 'function') {
      // Fallback to legacy
      window.drawLineChart(lineCanvas, d.monthlyTrend.map(t => ({
        month: t.month,
        revenue: t.revenue || 0,
      })));
    }

    // Doughnut chart — revenue sources (animated)
    const doughnutCanvas = document.getElementById('ofDoughnutChart');
    if (doughnutCanvas && d.revenueBreakdown && typeof window.drawAnimatedDoughnutChart === 'function') {
      const rb = d.revenueBreakdown;
      window.drawAnimatedDoughnutChart(doughnutCanvas, [
        { label: 'اشتراكات الصالة', value: rb.gymMemberships || 0, color: '#00e676' },
        { label: 'خدمات رقمية', value: rb.digitalServices || 0, color: '#00bcd4' },
        { label: 'أخرى', value: rb.other || 0, color: '#6b6b82' },
      ]);
    } else if (doughnutCanvas && d.revenueBreakdown && typeof window.drawDoughnutChart === 'function') {
      const rb = d.revenueBreakdown;
      window.drawDoughnutChart(doughnutCanvas, [
        { label: 'اشتراكات الصالة', value: rb.gymMemberships || 0, color: '#00e676' },
        { label: 'خدمات رقمية', value: rb.digitalServices || 0, color: '#00bcd4' },
        { label: 'أخرى', value: rb.other || 0, color: '#6b6b82' },
      ]);
    }

    // Stacked bar chart — income vs expenses (animated)
    const stackedCanvas = document.getElementById('ofStackedChart');
    const stackedData = d.monthlyIncomeExpense || d.monthlyTrend.map(t => ({
      month: t.month,
      income: t.revenue || 0,
      expense: 0,
    }));
    if (stackedCanvas && stackedData && typeof window.drawAnimatedStackedBarChart === 'function') {
      window.drawAnimatedStackedBarChart(stackedCanvas, stackedData.map(t => ({
        month: t.month,
        income: t.income || 0,
        expense: t.expense || 0,
      })));
    } else if (stackedCanvas && stackedData && typeof window.drawStackedBarChart === 'function') {
      window.drawStackedBarChart(stackedCanvas, stackedData.map(t => ({
        month: t.month,
        income: t.income || 0,
        expense: t.expense || 0,
      })));
    }
  }

  // =============================================
  // LOAD DASHBOARD DATA
  // =============================================
  window.loadOwnerFinancialDashboard = async function () {
    if (!window.M3DLAPI) return;

    // Increment request version to ignore stale responses
    const requestId = ++_dashboardRequestId;

    const kpisContainer = document.getElementById('ofKpis');
    const breakdownContainer = document.getElementById('ofBreakdown');
    const subContainer = document.getElementById('ofSubscription');

    if (!kpisContainer) return;

    // Show skeleton state
    kpisContainer.innerHTML = Array(8).fill('').map(() =>
      '<div class="of-kpi-card skeleton"><div class="of-kpi-value"></div><div class="of-kpi-label"></div></div>'
    ).join('');
    if (breakdownContainer) {
      breakdownContainer.innerHTML = Array(5).fill('').map(() =>
        '<div class="of-breakdown-card skeleton"><div class="of-breakdown-value"></div><div class="of-breakdown-label"></div></div>'
      ).join('');
    }
    if (subContainer) {
      subContainer.innerHTML = '<div class="of-loading">جاري التحميل...</div>';
    }

    // Build date params
    const params = {};
    if (window.__dateRange.from) params.from = window.__dateRange.from;
    if (window.__dateRange.to) params.to = window.__dateRange.to;

    try {
      const res = await window.M3DLAPI.getOwnerFinancialDashboard(params);

      // Ignore stale responses from earlier requests
      if (requestId !== _dashboardRequestId) return;

      // Handle both raw data or wrapped { success, data } formats
      const d = (res && res.success === false) ? null : (res?.data || res);
      if (!d) {
        showErrorState(kpisContainer, 'حدث خطأ في تحميل البيانات المالية');
        if (breakdownContainer) showErrorState(breakdownContainer, '');
        if (subContainer) showErrorState(subContainer, '');
        return;
      }

      // ── Animated KPIs with counters ──
      kpisContainer.innerHTML =
        '<div class="of-kpi-card"><div class="of-kpi-value of-counter" data-target="' + (d.periodRevenue || 0) + '">0</div><div class="of-kpi-label">إيرادات الفترة</div></div>' +
        '<div class="of-kpi-card"><div class="of-kpi-value of-kpi-green of-counter" data-target="' + (d.ownerRevenue || 0) + '">0</div><div class="of-kpi-label">صافي الربح</div></div>' +
        '<div class="of-kpi-card"><div class="of-kpi-value of-counter" data-target="' + (d.platformRevenue || 0) + '">0</div><div class="of-kpi-label">حصة المنصة</div></div>' +
        '<div class="of-kpi-card"><div class="of-kpi-value of-counter" data-target="' + (d.coachRevenue || 0) + '">0</div><div class="of-kpi-label">حصة المدربين</div></div>' +
        '<div class="of-kpi-card"><div class="of-kpi-value of-kpi-amber of-counter" data-target="' + (d.periodExpenses || 0) + '">0</div><div class="of-kpi-label">مصروفات الفترة</div></div>' +
        '<div class="of-kpi-card"><div class="of-kpi-value of-counter" data-target="' + (d.subscriptionFee?.monthlyFee || 0) + '">0</div><div class="of-kpi-label">رسوم الاشتراك</div></div>' +
        '<div class="of-kpi-card"><div class="of-kpi-value of-counter" data-target="' + (d.lifetimeRevenue || 0) + '">0</div><div class="of-kpi-label">إجمالي الإيرادات</div></div>' +
        '<div class="of-kpi-card"><div class="of-kpi-value' + (d.pendingPayout > 0 ? ' of-kpi-amber' : '') + ' of-counter" data-target="' + (d.pendingPayout || 0) + '">0</div><div class="of-kpi-label">مدفوعات معلقة</div></div>';

      // Start animated counters
      document.querySelectorAll('.of-counter').forEach(el => {
        const target = parseFloat(el.getAttribute('data-target')) || 0;
        animateCounterElement(el, target);
      });

      // ── Revenue Breakdown ──
      if (breakdownContainer && d.revenueBreakdown) {
        const rb = d.revenueBreakdown;
        breakdownContainer.innerHTML =
          '<div class="of-breakdown-card"><div class="of-breakdown-value of-counter" data-target="' + (rb.gymMemberships || 0) + '">0</div><div class="of-breakdown-label">اشتراكات الصالة</div></div>' +
          '<div class="of-breakdown-card"><div class="of-breakdown-value of-counter" data-target="' + (rb.digitalServices || 0) + '">0</div><div class="of-breakdown-label">الخدمات الرقمية</div></div>' +
          '<div class="of-breakdown-card"><div class="of-breakdown-value of-counter" data-target="' + (rb.other || 0) + '">0</div><div class="of-breakdown-label">إيرادات أخرى</div></div>' +
          '<div class="of-breakdown-card"><div class="of-breakdown-value of-counter" data-target="' + (d.coachEarnings || 0) + '">0</div><div class="of-breakdown-label">أرباح المدربين</div></div>' +
          '<div class="of-breakdown-card"><div class="of-breakdown-value of-counter" data-target="' + (d.platformEarnings || 0) + '">0</div><div class="of-breakdown-label">أرباح المنصة</div></div>';
        breakdownContainer.querySelectorAll('.of-counter').forEach(el => {
          const target = parseFloat(el.getAttribute('data-target')) || 0;
          animateCounterElement(el, target);
        });
      }

      // ── Subscription Fee ──
      if (subContainer && d.subscriptionFee) {
        const sf = d.subscriptionFee;
        const statusText = sf.paymentStatus === 'free' ? 'مجاني'
          : sf.paymentStatus === 'paid' ? 'تم الدفع' : 'معلق';
        const statusClass = sf.paymentStatus === 'free' ? 'of-status-free'
          : sf.paymentStatus === 'paid' ? 'of-status-paid' : 'of-status-pending';
        subContainer.innerHTML =
          '<div class="of-sub-info">' +
          '<div class="of-sub-row"><span class="of-sub-label">عدد الفروع</span><span class="of-sub-value">' + (sf.branchCount || 0) + '</span></div>' +
          '<div class="of-sub-row"><span class="of-sub-label">الرسوم الشهرية</span><span class="of-sub-value">' + formatCurrency(sf.monthlyFee) + '</span></div>' +
          '<div class="of-sub-row"><span class="of-sub-label">الفروع المجانية</span><span class="of-sub-value">' + (sf.freeBranches || 0) + '</span></div>' +
          '<div class="of-sub-row"><span class="of-sub-label">الفروع المدفوعة</span><span class="of-sub-value">' + (sf.paidBranches || 0) + '</span></div>' +
          '<div class="of-sub-row"><span class="of-sub-label">دورة الفوترة الحالية</span><span class="of-sub-value">' + (sf.currentBillingCycle || '—') + '</span></div>' +
          '<div class="of-sub-row"><span class="of-sub-label">تاريخ الفوترة القادم</span><span class="of-sub-value">' + formatDate(sf.nextBillingDate) + '</span></div>' +
          '<div class="of-sub-row"><span class="of-sub-label">حالة الدفع</span><span class="of-sub-value ' + statusClass + '">' + statusText + '</span></div>' +
          '</div>';
      }

      // ── Render Canvas Charts ──
      renderCharts(d);

      // ── Load transactions list ──
      window.loadOwnerFinancialTransactions();

      // ── Load Super Owner Analytics (if applicable) ──
      if (isSuperOwner()) {
        loadSuperOwnerAnalytics();
      }

    } catch (err) {
      showErrorState(kpisContainer, 'حدث خطأ في تحميل البيانات المالية');
      if (breakdownContainer) showErrorState(breakdownContainer, '');
      if (subContainer) showErrorState(subContainer, '');
      console.error('[owner-financial] loadOwnerFinancialDashboard error:', err);
    }
  };

  /**
   * Animated counter for a single element
   */
  function animateCounterElement(el, targetValue) {
    const duration = 1200;
    const startTime = performance.now();
    function update(currentTime) {
      const elapsed = currentTime - startTime;
      const progress = Math.min(elapsed / duration, 1);
      const easeProgress = 1 - Math.pow(1 - progress, 3);
      const current = Math.floor(targetValue * easeProgress);
      el.textContent = current.toLocaleString('ar-EG');
      if (progress < 1) requestAnimationFrame(update);
    }
    requestAnimationFrame(update);
  }

  /**
   * Show error state with retry button
   */
  function showErrorState(container, message) {
    if (!container) return;
    container.innerHTML =
      '<div class="of-empty">' +
      (message ? '<p>' + escapeHtml(message) + '</p>' : '') +
      '<button class="btn btn-sm btn-primary" onclick="window.loadOwnerFinancialDashboard()">إعادة المحاولة</button>' +
      '</div>';
  }

  // =============================================
  // SUPER OWNER ANALYTICS (integrated inside financial page)
  // =============================================
  function getRankBadge(index) {
    const rankClasses = ['rank-1', 'rank-2', 'rank-3', 'rank-other'];
    const cls = rankClasses[Math.min(index, 3)];
    return '<span class="rank-badge ' + cls + '">' + (index + 1) + '</span>';
  }

  async function loadSuperOwnerAnalytics() {
    const soaSection = document.getElementById('soaSection');
    if (!soaSection) return;
    soaSection.style.display = 'block';

    const summaryContainer = document.getElementById('soaSummaryCards');
    const topGymsContainer = document.getElementById('soaTopGyms');
    const lowGymsContainer = document.getElementById('soaLowGyms');
    const fastGymsContainer = document.getElementById('soaFastGyms');
    const mostMembersContainer = document.getElementById('soaMostMembers');
    const leastMembersContainer = document.getElementById('soaLeastMembers');
    const distContainer = document.getElementById('soaDistribution');

    try {
      const res = await window.M3DLAPI.getSuperOwnerFinancialAnalytics();
      const d = res?.data || res;

      if (!d || (res && res.success === false)) return;

      // ── Summary Cards ──
      if (summaryContainer && d.summaryCards) {
        const sc = d.summaryCards;
        summaryContainer.innerHTML =
          '<div class="soa-summary-card"><div class="soa-summary-value of-counter" data-target="' + (sc.totalGyms || 0) + '">0</div><div class="soa-summary-label">إجمالي الجيمات</div></div>' +
          '<div class="soa-summary-card"><div class="soa-summary-value soa-summary-green of-counter" data-target="' + (sc.activeGyms || 0) + '">0</div><div class="soa-summary-label">الجيمات النشطة</div></div>' +
          '<div class="soa-summary-card"><div class="soa-summary-value soa-summary-red of-counter" data-target="' + (sc.inactiveGyms || 0) + '">0</div><div class="soa-summary-label">الجيمات غير النشطة</div></div>' +
          '<div class="soa-summary-card"><div class="soa-summary-value of-counter" data-target="' + Math.round(sc.averageRevenue || 0) + '">0</div><div class="soa-summary-label">متوسط الإيرادات</div></div>' +
          '<div class="soa-summary-card"><div class="soa-summary-value of-counter" data-target="' + Math.round(sc.averageMembers || 0) + '">0</div><div class="soa-summary-label">متوسط الأعضاء</div></div>' +
          '<div class="soa-summary-card"><div class="soa-summary-value soa-summary-amber of-counter" data-target="' + Math.round(sc.highestMonthlyRevenue || 0) + '">0</div><div class="soa-summary-label">أعلى إيراد شهري</div></div>';
        summaryContainer.querySelectorAll('.of-counter').forEach(el => {
          const target = parseFloat(el.getAttribute('data-target')) || 0;
          animateCounterElement(el, target);
        });
      }

      // ── Top 10 Gyms ──
      if (topGymsContainer && d.top10GymsByRevenue) {
        topGymsContainer.innerHTML = d.top10GymsByRevenue.length
          ? '<table class="of-table"><thead><tr><th>#</th><th>اسم الجيم</th><th>الإيرادات</th><th>المصروفات</th><th>الفروع</th><th>المدربين</th><th>الأعضاء</th><th>الحالة</th></tr></thead><tbody>' +
            d.top10GymsByRevenue.map((g, i) =>
              '<tr><td>' + getRankBadge(i) + '</td><td>' + escapeHtml(g.name) + '</td><td>' + formatCurrency(g.revenue) + '</td><td>' + formatCurrency(g.expenses) + '</td><td>' + (g.branches || 0) + '</td><td>' + (g.coaches || 0) + '</td><td>' + (g.trainees || 0) + '</td><td><span class="' + (g.isActive ? 'soa-status-active' : 'soa-status-inactive') + '">' + (g.isActive ? 'نشط' : 'غير نشط') + '</span></td></tr>'
            ).join('') +
            '</tbody></table>'
          : '<div class="of-empty">لا توجد بيانات كافية</div>';
      }

      // ── Lowest Revenue Gyms ──
      if (lowGymsContainer && d.lowestRevenueGyms) {
        lowGymsContainer.innerHTML = d.lowestRevenueGyms.length
          ? '<table class="of-table"><thead><tr><th>#</th><th>اسم الجيم</th><th>الإيرادات</th><th>المصروفات</th><th>الفروع</th><th>الأعضاء</th><th>الحالة</th></tr></thead><tbody>' +
            d.lowestRevenueGyms.map((g, i) =>
              '<tr><td>' + getRankBadge(i) + '</td><td>' + escapeHtml(g.name) + '</td><td>' + formatCurrency(g.revenue) + '</td><td>' + formatCurrency(g.expenses) + '</td><td>' + (g.branches || 0) + '</td><td>' + (g.trainees || 0) + '</td><td><span class="' + (g.isActive ? 'soa-status-active' : 'soa-status-inactive') + '">' + (g.isActive ? 'نشط' : 'غير نشط') + '</span></td></tr>'
            ).join('') +
            '</tbody></table>'
          : '<div class="of-empty">لا توجد بيانات كافية</div>';
      }

      // ── Fastest Growing Gyms ──
      if (fastGymsContainer && d.fastestGrowingGyms) {
        fastGymsContainer.innerHTML = d.fastestGrowingGyms.length
          ? '<table class="of-table"><thead><tr><th>#</th><th>اسم الجيم</th><th>الفروع</th><th>الإيرادات</th><th>الأعضاء</th><th>الحالة</th></tr></thead><tbody>' +
            d.fastestGrowingGyms.map((g, i) =>
              '<tr><td>' + getRankBadge(i) + '</td><td>' + escapeHtml(g.name) + '</td><td>' + (g.branches || 0) + '</td><td>' + formatCurrency(g.revenue) + '</td><td>' + (g.trainees || 0) + '</td><td><span class="' + (g.isActive ? 'soa-status-active' : 'soa-status-inactive') + '">' + (g.isActive ? 'نشط' : 'غير نشط') + '</span></td></tr>'
            ).join('') +
            '</tbody></table>'
          : '<div class="of-empty">لا توجد بيانات كافية</div>';
      }

      // ── Most Members ──
      if (mostMembersContainer && d.mostMembers) {
        mostMembersContainer.innerHTML = d.mostMembers.length
          ? '<table class="of-table"><thead><tr><th>#</th><th>اسم الجيم</th><th>الأعضاء</th><th>الإيرادات</th><th>الحالة</th></tr></thead><tbody>' +
            d.mostMembers.map((g, i) =>
              '<tr><td>' + getRankBadge(i) + '</td><td>' + escapeHtml(g.name) + '</td><td>' + (g.trainees || 0) + '</td><td>' + formatCurrency(g.revenue) + '</td><td><span class="' + (g.isActive ? 'soa-status-active' : 'soa-status-inactive') + '">' + (g.isActive ? 'نشط' : 'غير نشط') + '</span></td></tr>'
            ).join('') +
            '</tbody></table>'
          : '<div class="of-empty">لا توجد بيانات كافية</div>';
      }

      // ── Least Members ──
      if (leastMembersContainer && d.leastMembers) {
        leastMembersContainer.innerHTML = d.leastMembers.length
          ? '<table class="of-table"><thead><tr><th>#</th><th>اسم الجيم</th><th>الأعضاء</th><th>الإيرادات</th><th>الحالة</th></tr></thead><tbody>' +
            d.leastMembers.map((g, i) =>
              '<tr><td>' + getRankBadge(i) + '</td><td>' + escapeHtml(g.name) + '</td><td>' + (g.trainees || 0) + '</td><td>' + formatCurrency(g.revenue) + '</td><td><span class="' + (g.isActive ? 'soa-status-active' : 'soa-status-inactive') + '">' + (g.isActive ? 'نشط' : 'غير نشط') + '</span></td></tr>'
            ).join('') +
            '</tbody></table>'
          : '<div class="of-empty">لا توجد بيانات كافية</div>';
      }

      // ── Revenue Distribution ──
      if (distContainer && d.revenueDistribution) {
        const rd = d.revenueDistribution;
        distContainer.innerHTML =
          '<div class="of-breakdown-card"><div class="of-breakdown-value of-counter" data-target="' + Math.round(rd.totalPlatformIncome || 0) + '">0</div><div class="of-breakdown-label">إجمالي دخل المنصة</div></div>' +
          '<div class="of-breakdown-card"><div class="of-breakdown-value of-counter" data-target="' + Math.round(rd.subscriptionIncome || 0) + '">0</div><div class="of-breakdown-label">دخل الاشتراكات</div></div>' +
          '<div class="of-breakdown-card"><div class="of-breakdown-value of-counter" data-target="' + Math.round(rd.digitalServiceIncome || 0) + '">0</div><div class="of-breakdown-label">حصة الخدمات الرقمية</div></div>' +
          '<div class="of-breakdown-card"><div class="of-breakdown-value of-counter" data-target="' + Math.round(rd.platformShare || 0) + '">0</div><div class="of-breakdown-label">حصة المنصة</div></div>' +
          '<div class="of-breakdown-card"><div class="of-breakdown-value of-counter" data-target="' + Math.round(rd.coachShare || 0) + '">0</div><div class="of-breakdown-label">حصة المدربين</div></div>';
        distContainer.querySelectorAll('.of-counter').forEach(el => {
          const target = parseFloat(el.getAttribute('data-target')) || 0;
          animateCounterElement(el, target);
        });
      }
    } catch (err) {
      console.error('[owner-financial] loadSuperOwnerAnalytics error:', err);
    }
  }

  // =============================================
  // LOAD TRANSACTIONS
  // =============================================
  window.loadOwnerFinancialTransactions = async function (page = 1) {
    const container = document.getElementById('ofTransactions');
    const pagination = document.getElementById('ofPagination');
    if (!container || !window.M3DLAPI) return;

    container.innerHTML = '<div class="of-loading">جاري تحميل المعاملات...</div>';

    const search = document.getElementById('ofSearch')?.value || '';
    const category = document.getElementById('ofCategoryFilter')?.value || '';

    const params = { page, limit: 20 };
    if (search) params.search = search;
    if (category) params.category = category;
    if (window.__dateRange.from) params.from = window.__dateRange.from;
    if (window.__dateRange.to) params.to = window.__dateRange.to;

    try {
      const res = await window.M3DLAPI.getOwnerFinancialTransactions(params);

      // Handle both wrapped and unwrapped formats
      const success = !res || res.success === false ? false : true;
      const data = res?.data || (Array.isArray(res) ? res : []);
      const meta = res?.meta || null;

      if (!success || !data || data.length === 0) {
        container.innerHTML =
          '<div class="of-empty">' +
          '<p>لا توجد معاملات مالية في هذه الفترة</p>' +
          '<button class="btn btn-sm btn-ghost" onclick="window.loadOwnerFinancialTransactions()">إعادة المحاولة</button>' +
          '</div>';
        if (pagination) pagination.innerHTML = '';
        return;
      }

      container.innerHTML =
        '<table class="of-table"><thead><tr>' +
        '<th>التاريخ</th><th>المتدرب</th><th>الخدمة</th><th>المبلغ</th><th>حصة المدرب</th><th>حصة المنصة</th><th>الحالة</th><th></th>' +
        '</tr></thead><tbody>' +
        data.map(t => {
          const statusClass = t.status === 'completed' ? 'of-status-paid' : 'of-status-pending';
          const statusText = t.status === 'completed' ? 'مكتمل' : 'معلق';
          return '<tr class="of-table-row" onclick="openTransactionModal(\'' + t.id + '\')">' +
            '<td>' + formatDate(t.date || t.createdAt) + '</td>' +
            '<td>' + escapeHtml(t.trainee || t.member?.name || '—') + '</td>' +
            '<td>' + escapeHtml(t.service || t.category || '—') + '</td>' +
            '<td>' + formatCurrency(t.amount) + '</td>' +
            '<td>' + formatCurrency(t.coachShare) + '</td>' +
            '<td>' + formatCurrency(t.platformShare) + '</td>' +
            '<td><span class="' + statusClass + '">' + statusText + '</span></td>' +
            '<td><button class="btn btn-sm btn-ghost" onclick="event.stopPropagation(); openTransactionModal(\'' + t.id + '\')">تفاصيل</button></td>' +
            '</tr>';
        }).join('') +
        '</tbody></table>';

      if (pagination && meta) {
        const totalPages = meta.pages || 1;
        pagination.innerHTML =
          '<button class="btn btn-sm ' + (meta.page <= 1 ? 'btn-secondary' : 'btn-ghost') + '" onclick="loadOwnerFinancialTransactions(' + (meta.page - 1) + ')" ' + (meta.page <= 1 ? 'disabled' : '') + '>السابق</button>' +
          '<span class="of-page-info">صفحة ' + meta.page + ' من ' + totalPages + ' (' + meta.total + ')</span>' +
          '<button class="btn btn-sm ' + (meta.page >= totalPages ? 'btn-secondary' : 'btn-ghost') + '" onclick="loadOwnerFinancialTransactions(' + (meta.page + 1) + ')" ' + (meta.page >= totalPages ? 'disabled' : '') + '>التالي</button>';
      }

    } catch (err) {
      container.innerHTML =
        '<div class="of-empty">' +
        '<p>حدث خطأ في تحميل المعاملات</p>' +
        '<button class="btn btn-sm btn-primary" onclick="window.loadOwnerFinancialTransactions()">إعادة المحاولة</button>' +
        '</div>';
      console.error('[owner-financial] loadOwnerFinancialTransactions error:', err);
    }
  };

  // =============================================
  // TRANSACTION DETAIL MODAL (Enhanced)
  // =============================================
  // Track current request version to prevent race conditions
  let _dashboardRequestId = 0;

  function closeModalOverlay(overlay) {
    if (!overlay || !overlay.parentNode) return;
    overlay.remove();
    // Clean up escape handler — find and remove it
    const handlers = overlay._escHandlers;
    if (handlers) {
      handlers.forEach(h => document.removeEventListener('keydown', h));
    }
  }

  // Expose for inline onclick handlers in modal HTML
  window.closeModalOverlay = closeModalOverlay;

  window.openTransactionModal = async function (transactionId) {
    if (!window.M3DLAPI) return;

    const overlay = document.createElement('div');
    overlay.className = 'modal-overlay';
    overlay._escHandlers = [];
    overlay.innerHTML =
      '<div class="modal-card of-modal">' +
      '<div class="of-modal-loading">' +
      '<div class="of-modal-skeleton">' +
      '<div class="of-modal-skeleton-line" style="width: 60%; height: 24px;"></div>' +
      '<div class="of-modal-skeleton-line" style="width: 80%;"></div>' +
      '<div class="of-modal-skeleton-line" style="width: 50%;"></div>' +
      '<div class="of-modal-skeleton-line" style="width: 70%;"></div>' +
      '</div>' +
      '<p class="of-modal-loading-text">جاري تحميل التفاصيل...</p>' +
      '</div>' +
      '</div>';
    document.body.appendChild(overlay);

    // Unified close handler for overlay click
    overlay.addEventListener('click', function (e) {
      if (e.target === overlay) closeModalOverlay(overlay);
    });

    // Close on Escape key — tracked on overlay for cleanup
    const escHandler = function (e) {
      if (e.key === 'Escape') {
        closeModalOverlay(overlay);
      }
    };
    overlay._escHandlers.push(escHandler);
    document.addEventListener('keydown', escHandler);

    try {
      const res = await window.M3DLAPI.getOwnerFinancialTransaction(transactionId);
      const d = res?.data || res;

      if (!d || (res && res.success === false)) {
        overlay.querySelector('.modal-card').innerHTML =
          '<div class="of-modal-header">' +
          '<h2>تفاصيل المعاملة</h2>' +
          '<button class="of-modal-close" onclick="closeModalOverlay(this.closest(\'.modal-overlay\'))">&times;</button>' +
          '</div>' +
          '<div class="of-modal-body">' +
          '<div class="of-empty">' +
          '<p>حدث خطأ في تحميل التفاصيل</p>' +
          '<button class="btn btn-sm btn-primary" onclick="closeModalOverlay(this.closest(\'.modal-overlay\')); openTransactionModal(\'' + transactionId + '\')">إعادة المحاولة</button>' +
          '</div>' +
          '</div>';
        return;
      }

      const categoryLabel = getCategoryLabel(d.category);
      const isOwnerOrSuper = isSuperOwner();

      overlay.querySelector('.modal-card').innerHTML =
        '<div class="of-modal-header">' +
        '<h2>تفاصيل المعاملة</h2>' +
        '<button class="of-modal-close" onclick="closeModalOverlay(this.closest(\'.modal-overlay\'))">&times;</button>' +
        '</div>' +
        '<div class="of-modal-body">' +
        // General Section
        '<div class="of-modal-section">' +
        '<h4>عام</h4>' +
        '<div class="of-modal-row"><span class="of-modal-label">رقم المعاملة</span><span class="of-modal-value" dir="ltr">' + truncateId(d.id) + '</span></div>' +
        (d.invoiceNumber ? '<div class="of-modal-row"><span class="of-modal-label">رقم الفاتورة</span><span class="of-modal-value" dir="ltr">' + escapeHtml(d.invoiceNumber) + '</span></div>' : '') +
        '<div class="of-modal-row"><span class="of-modal-label">الحالة</span><span class="of-modal-value of-status-paid">مكتمل</span></div>' +
        '<div class="of-modal-row"><span class="of-modal-label">الفئة</span><span class="of-modal-value">' + escapeHtml(categoryLabel) + '</span></div>' +
        '<div class="of-modal-row"><span class="of-modal-label">المبلغ</span><span class="of-modal-value">' + formatCurrency(d.amount) + '</span></div>' +
        '<div class="of-modal-row"><span class="of-modal-label">تاريخ الإنشاء</span><span class="of-modal-value">' + formatDateTime(d.createdAt) + '</span></div>' +
        '<div class="of-modal-row"><span class="of-modal-label">آخر تحديث</span><span class="of-modal-value">' + formatDateTime(d.updatedAt) + '</span></div>' +
        '</div>' +
        // Member Section
        (d.member ? '<div class="of-modal-section">' +
          '<h4>العضو</h4>' +
          '<div class="of-modal-row"><span class="of-modal-label">الاسم</span><span class="of-modal-value">' + escapeHtml(d.member.name || '—') + '</span></div>' +
          '<div class="of-modal-row"><span class="of-modal-label">البريد</span><span class="of-modal-value" dir="ltr">' + escapeHtml(d.member.email || '—') + '</span></div>' +
          '</div>' : '') +
        // Coach Section (if exists)
        (d.coach ? '<div class="of-modal-section">' +
          '<h4>المدرب</h4>' +
          '<div class="of-modal-row"><span class="of-modal-label">الاسم</span><span class="of-modal-value">' + escapeHtml(d.coach.name || '—') + '</span></div>' +
          '<div class="of-modal-row"><span class="of-modal-label">البريد</span><span class="of-modal-value" dir="ltr">' + escapeHtml(d.coach.email || '—') + '</span></div>' +
          '</div>' : '') +
        // Gym Section
        (d.gym ? '<div class="of-modal-section">' +
          '<h4>الصالة</h4>' +
          '<div class="of-modal-row"><span class="of-modal-label">اسم الصالة</span><span class="of-modal-value">' + escapeHtml(d.gym.name || '—') + '</span></div>' +
          (d.branch && d.branch.name !== '—' ? '<div class="of-modal-row"><span class="of-modal-label">الفرع</span><span class="of-modal-value">' + escapeHtml(d.branch.name || '—') + '</span></div>' : '') +
          '</div>' : '') +
        // Payment Section
        (d.payment ? '<div class="of-modal-section">' +
          '<h4>الدفع</h4>' +
          '<div class="of-modal-row"><span class="of-modal-label">طريقة الدفع</span><span class="of-modal-value">' + escapeHtml(d.payment.method || '—') + '</span></div>' +
          '<div class="of-modal-row"><span class="of-modal-label">بوابة الدفع</span><span class="of-modal-value">' + escapeHtml(d.payment.gateway || '—') + '</span></div>' +
          '<div class="of-modal-row"><span class="of-modal-label">المرجع</span><span class="of-modal-value" dir="ltr">' + escapeHtml(d.payment.reference || '—') + '</span></div>' +
          '</div>' : '') +
        // Notes Section
        (d.notes ? '<div class="of-modal-section">' +
          '<h4>ملاحظات</h4>' +
          '<div class="of-modal-row"><span class="of-modal-label">الوصف</span><span class="of-modal-value">' + escapeHtml(d.notes.description || '—') + '</span></div>' +
          (isOwnerOrSuper && d.notes.internalNotes ? '<div class="of-modal-row"><span class="of-modal-label">ملاحظات داخلية</span><span class="of-modal-value">' + escapeHtml(d.notes.internalNotes || '—') + '</span></div>' : '') +
          '</div>' : '') +
        '</div>';
    } catch (err) {
      overlay.querySelector('.modal-card').innerHTML =
        '<div class="of-modal-header">' +
        '<h2>تفاصيل المعاملة</h2>' +
        '<button class="of-modal-close" onclick="closeModalOverlay(this.closest(\'.modal-overlay\'))">&times;</button>' +
        '</div>' +
        '<div class="of-modal-body">' +
        '<div class="of-empty">' +
        '<p>حدث خطأ في تحميل التفاصيل</p>' +
        '<button class="btn btn-sm btn-primary" onclick="closeModalOverlay(this.closest(\'.modal-overlay\')); openTransactionModal(\'' + transactionId + '\')">إعادة المحاولة</button>' +
        '</div>' +
        '</div>';
      console.error('[owner-financial] openTransactionModal error:', err);
    }
  };

  // =============================================
  // AUTO-INIT on page load
  // =============================================
  document.addEventListener('DOMContentLoaded', function () {
    if (document.body.getAttribute('data-m3dl-page') === 'owner-financial') {
      if (window.M3DLAPI && !window.M3DLAPI.requireAuth('owner')) return;
      window.loadOwnerFinancialDashboard();
    }
  });

})();