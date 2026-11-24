/**
 * Role pricing pages (owner-pricing.html / coach-pricing.html).
 * Renders the live subscription package catalog from GET /packages so both
 * roles see exactly what trainees pay — same source as trainee-subscription.
 */
(function () {
  'use strict';

  const api = () => window.M3DLAPI;

  async function call(path, options = {}) {
    const res = await api().fetch(path, options);
    if (res && typeof res === 'object' && res.success === false) {
      const msg = (res.error && res.error.message) || res.message || 'حدث خطأ';
      throw new Error(msg);
    }
    return res;
  }

  function escapeHtml(s) {
    return String(s == null ? '' : s)
      .replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;').replace(/'/g, '&#39;');
  }

  function renderPackages(packages) {
    const grid = document.getElementById('ownerPackagesGrid') || document.getElementById('coachPackagesGrid');
    if (!grid) return;

    if (!Array.isArray(packages) || !packages.length) {
      grid.innerHTML = '<div class="empty-state"><p>لا توجد باقات متاحة حاليًا</p></div>';
      return;
    }

    grid.innerHTML = packages.map(function (p) {
      const feats = (p.features || []).slice(0, 5);
      return '' +
        '<div class="pricing-tier-card' + (p.hasCoach ? ' featured' : '') + '">' +
          '<h3>' + escapeHtml(p.nameAr || p.name) + '</h3>' +
          '<div class="price">' + Number((p.myPrice != null ? p.myPrice : p.price) || 0).toLocaleString('ar-EG') +
            ' <small>ج.م / ' + Number(p.months || 1).toLocaleString('ar-EG') + ' شهر</small></div>' +
          (p.description ? '<p>' + escapeHtml(p.description) + '</p>' : '') +
          (feats.length ? '<ul>' + feats.map(function (f) { return '<li>' + escapeHtml(f) + '</li>'; }).join('') +
            ((p.features || []).length > 5 ? '<li style="color:var(--text-muted);">+ ' + ((p.features.length) - 5) + ' أخرى</li>' : '') +
            '</ul>' : '') +
          '<div style="font-size:0.75rem;color:var(--text-muted);">' +
            (p.hasCoach ? 'مع كابتن' : 'استخدام مستقل — بدون كابتن') + '</div>' +
        '</div>';
    }).join('');
  }

  async function loadPackages() {
    const grid = document.getElementById('ownerPackagesGrid') || document.getElementById('coachPackagesGrid');
    if (!grid) return;
    try {
      const packages = (await call('/packages')) || [];
      renderPackages(packages);
    } catch (e) {
      grid.innerHTML = '<div class="empty-state"><h3>تعذر تحميل الباقات</h3><p>' +
        escapeHtml(e.message || 'خطأ في الاتصال') + '</p></div>';
    }
  }

  document.addEventListener('DOMContentLoaded', function () {
    if (api() && api().getToken && api().getToken()) {
      loadPackages();
    } else {
      const grid = document.getElementById('ownerPackagesGrid') || document.getElementById('coachPackagesGrid');
      if (grid) {
        grid.innerHTML = '<div class="empty-state"><p>سجّل الدخول لعرض الباقات الحالية</p></div>';
      }
    }
  });
})();
