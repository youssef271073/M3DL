/**
 * Super Owner — Subscriptions & Pricing dashboard.
 * Real API wiring: packages (create/edit price/deactivate), discount
 * campaigns (offers), and offer broadcast to all trainees.
 */
(function () {
  'use strict';

  const api = () => window.M3DLAPI;

  // M3DLAPI.fetch resolves to the RAW `data` payload on success and to
  // `{ success:false, data:null, error:{...} }` on business/network failures.
  async function call(path, options = {}) {
    const res = await api().fetch(path, options);
    if (res && typeof res === 'object' && res.success === false) {
      const msg = (res.error && res.error.message) || res.message || 'حدث خطأ';
      throw new Error(msg);
    }
    return res;
  }

  function showToast(message, type) {
    const container = document.getElementById('toastContainer');
    if (!container) return;
    const toast = document.createElement('div');
    toast.className = 'toast ' + (type || 'info');
    toast.innerHTML = '<span>' + message + '</span><button class="toast-close" onclick="this.parentElement.remove()">' +
      '<img src="svg/close.png" alt="close" style="width:14px;height:14px;vertical-align:middle;" /></button>';
    container.appendChild(toast);
    setTimeout(function () { toast.remove(); }, 4000);
  }

  // ---------- Modal helpers (class name matches owner-dashboard.css) ----------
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

  document.addEventListener('click', function (e) {
    if (e.target && e.target.classList && e.target.classList.contains('owner-modal')) {
      closeModal(e.target.id);
    }
  });
  document.addEventListener('keydown', function (e) {
    if (e.key === 'Escape') {
      document.querySelectorAll('.owner-modal.show').forEach(function (m) { closeModal(m.id); });
    }
  });

  // ---------- State ----------
  let packages = [];
  let campaigns = [];

  const fmtEGP = (n) => Number(n || 0).toLocaleString('ar-EG') + ' ج.م';

  // ---------- Stats ----------
  async function loadStats() {
    try {
      const snap = await call('/super-owner/snapshot');
      const stats = (snap && snap.stats) || snap || {};
      const rev = document.getElementById('statRevenue');
      const subs = document.getElementById('statSubs');
      if (rev) rev.textContent = fmtEGP(stats.totalRevenue || snap?.grossRevenue || 0);
      if (subs) subs.textContent = Number(stats.activeSubscriptions || 0).toLocaleString('ar-EG');
    } catch (e) {
      const rev = document.getElementById('statRevenue');
      const subs = document.getElementById('statSubs');
      if (rev) rev.textContent = '—';
      if (subs) subs.textContent = '—';
    }

    const pEl = document.getElementById('statPackages');
    const cEl = document.getElementById('statCampaigns');
    if (pEl) pEl.textContent = packages.length ? packages.length.toLocaleString('ar-EG') : '—';
    if (cEl) {
      const active = campaigns.filter(c => c.isActive !== false).length;
      cEl.textContent = campaigns.length ? active.toLocaleString('ar-EG') : '—';
    }
  }

  // ---------- Packages ----------
  async function loadPackages() {
    const grid = document.getElementById('plansList');
    try {
      // ?all=1 → super owner sees deactivated packages too (re-activatable).
      packages = (await call('/packages?all=1')) || [];
      renderPlans();
    } catch (e) {
      if (grid) {
        grid.innerHTML = '<div class="empty-state"><div class="empty-icon">⚠️</div>' +
          '<h3>تعذر تحميل الباقات</h3><p>' + e.message + '</p></div>';
      }
    }
    loadStats();
  }

  window.renderPlans = function () {
    const grid = document.getElementById('plansList');
    if (!grid) return;
    const q = (document.getElementById('planSearch')?.value || '').trim().toLowerCase();
    const list = packages.filter(p => {
      if (!q) return true;
      return (p.name || '').toLowerCase().includes(q) ||
             (p.nameAr || '').toLowerCase().includes(q);
    });

    if (!list.length) {
      grid.innerHTML = '<div class="empty-state"><div class="empty-icon">' +
        '<img src="svg/plans.png" alt="Plans" style="width:22px;height:22px;vertical-align:middle;" /></div>' +
        '<h3>لا توجد باقات</h3><p>' + (q ? 'لا نتائج مطابقة للبحث' : 'أضف باقة جديدة لتظهر هنا') + '</p></div>';
      return;
    }

    grid.innerHTML = list.map(function (p) {
      const inactive = p.isActive === false;
      const feats = (p.features || []).slice(0, 4);
      return '' +
        '<div class="plan-card" style="background:var(--surface);border:1px solid ' + (inactive ? 'var(--border)' : 'var(--primary)') +
        ';border-radius:var(--radius-lg);padding:var(--space-5);display:flex;flex-direction:column;gap:var(--space-3);opacity:' + (inactive ? '0.65' : '1') + ';">' +
          '<div style="display:flex;justify-content:space-between;align-items:flex-start;gap:8px;">' +
            '<div>' +
              '<h3 style="margin:0;font-size:1rem;font-weight:800;color:var(--text);">' + escapeHtml(p.nameAr || p.name) + '</h3>' +
              '<p style="margin:2px 0 0;font-size:0.75rem;color:var(--text-muted);">' + escapeHtml(p.name || '') +
                (p.hasCoach ? ' · مع كابتن' : ' · ذاتي') + '</p>' +
            '</div>' +
            '<span class="badge ' + (inactive ? '' : 'green-badge') + '" style="font-size:0.7rem;' +
              (inactive ? 'background:rgba(239,68,68,.15);color:#ef4444;' : '') + '">' +
              (inactive ? 'موقوفة' : 'نشطة') + '</span>' +
          '</div>' +
          '<div style="display:flex;align-items:baseline;gap:6px;">' +
            '<strong style="font-size:1.6rem;font-weight:900;color:var(--primary);">' + Number(p.price || 0).toLocaleString('ar-EG') + '</strong>' +
            '<span style="font-size:0.8rem;color:var(--text-muted);">ج.م / ' + Number(p.months || 1).toLocaleString('ar-EG') + ' شهر</span>' +
          '</div>' +
          (feats.length ? '<ul style="margin:0;padding:0 18px 0 0;list-style:none;display:flex;flex-direction:column;gap:4px;font-size:0.8rem;color:var(--text-secondary);">' +
            feats.map(f => '<li>• ' + escapeHtml(f) + '</li>').join('') +
            ((p.features || []).length > 4 ? '<li style="color:var(--text-muted);">+ ' + ((p.features.length) - 4) + ' أخرى</li>' : '') +
            '</ul>' : '') +
          (p.description ? '<p style="margin:0;font-size:0.78rem;color:var(--text-muted);">' + escapeHtml(p.description) + '</p>' : '') +
          '<div style="margin-top:auto;display:flex;gap:8px;">' +
            '<button class="owner-main-btn" style="flex:1;padding:9px;font-size:0.85rem;" onclick="openEditPackage(\'' + p.id + '\')">تعديل السعر والباقة</button>' +
            '<button class="owner-outline-btn" style="flex:1;padding:9px;font-size:0.85rem;" onclick="togglePackage(\'' + p.id + '\',' + (!inactive) + ')">' +
              (inactive ? 'تفعيل' : 'إيقاف') + '</button>' +
          '</div>' +
        '</div>';
    }).join('');
  };

  function escapeHtml(s) {
    return String(s == null ? '' : s)
      .replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;').replace(/'/g, '&#39;');
  }

  window.openPlanModal = function () {
    const f = document.getElementById('planForm');
    if (f) f.reset();
    const idField = f && f.querySelector('[name="packageId"]');
    if (idField) idField.value = '';
    const monthsField = f && f.querySelector('[name="months"]');
    if (monthsField) monthsField.value = '1';
    const title = document.getElementById('planModalTitle');
    if (title) title.innerHTML = '<img src="svg/add.png" alt="Add" style="width:16px;height:16px;vertical-align:middle;margin-left:4px;" /> باقة جديدة';
    openModal('planModal');
  };

  window.openEditPackage = function (id) {
    const p = packages.find(x => x.id === id);
    if (!p) return;
    const f = document.getElementById('planForm');
    if (!f) return;
    f.reset();
    f.querySelector('[name="name"]').value = p.name || '';
    f.querySelector('[name="nameAr"]').value = p.nameAr || '';
    f.querySelector('[name="price"]').value = p.price != null ? p.price : 0;
    f.querySelector('[name="months"]').value = p.months != null ? p.months : 1;
    f.querySelector('[name="hasCoach"]').value = String(!!p.hasCoach);
    f.querySelector('[name="isActive"]').value = String(p.isActive !== false);
    f.querySelector('[name="features"]').value = (p.features || []).join('\n');
    f.querySelector('[name="description"]').value = p.description || '';
    f.querySelector('[name="packageId"]').value = p.id;
    const title = document.getElementById('planModalTitle');
    if (title) title.innerHTML = '<img src="svg/plans.png" alt="Edit" style="width:16px;height:16px;vertical-align:middle;margin-left:4px;" /> تعديل: ' + escapeHtml(p.nameAr || p.name);
    openModal('planModal');
  };

  window.submitPlan = async function (e) {
    e.preventDefault();
    const f = e.target;
    const id = f.querySelector('[name="packageId"]').value;
    const payload = {
      name: f.querySelector('[name="name"]').value.trim(),
      nameAr: f.querySelector('[name="nameAr"]').value.trim() || undefined,
      price: Number(f.querySelector('[name="price"]').value),
      months: Number(f.querySelector('[name="months"]').value) || 1,
      hasCoach: f.querySelector('[name="hasCoach"]').value === 'true',
      isActive: f.querySelector('[name="isActive"]').value === 'true',
      features: f.querySelector('[name="features"]').value.split('\n').map(s => s.trim()).filter(Boolean),
      description: f.querySelector('[name="description"]').value.trim() || undefined,
    };
    if (!payload.name || isNaN(payload.price)) {
      showToast('اسم الباقة والسعر مطلوبان', 'error');
      return;
    }
    try {
      if (id) {
        await call('/packages/' + encodeURIComponent(id), {
          method: 'PUT',
          body: JSON.stringify(payload),
        });
        showToast('تم تحديث الباقة والسعر بنجاح', 'success');
      } else {
        await call('/packages', {
          method: 'POST',
          body: JSON.stringify(payload),
        });
        showToast('تم إنشاء الباقة بنجاح', 'success');
      }
      closeModal('planModal');
      await loadPackages();
    } catch (err) {
      showToast(err.message || 'تعذر حفظ الباقة', 'error');
    }
  };

  window.togglePackage = async function (id, deactivate) {
    if (deactivate && !confirm('هل تريد إيقاف هذه الباقة؟ لن تظهر للمتدربين الجدد.')) return;
    try {
      await call('/packages/' + encodeURIComponent(id), {
        method: deactivate ? 'DELETE' : 'PUT',
        body: deactivate ? undefined : JSON.stringify({ isActive: true }),
      });
      showToast(deactivate ? 'تم إيقاف الباقة' : 'تم تفعيل الباقة', 'success');
      await loadPackages();
    } catch (err) {
      showToast(err.message || 'تعذر تنفيذ العملية', 'error');
    }
  };

  // ---------- Discount campaigns (offers) ----------
  async function loadCampaigns() {
    const body = document.getElementById('campaignsBody');
    try {
      const res = await call('/discount/campaigns');
      campaigns = Array.isArray(res) ? res : (res && res.data) || [];
    } catch (e) {
      campaigns = [];
      if (body) {
        body.innerHTML = '<tr><td colspan="5" class="empty-table-cell"><div class="empty-state"><p>' +
          escapeHtml(e.message || 'تعذر تحميل الحملات') + '</p></div></td></tr>';
      }
      loadStats();
      return;
    }
    renderCampaigns();
    loadStats();
  }

  function renderCampaigns() {
    const body = document.getElementById('campaignsBody');
    if (!body) return;
    if (!campaigns.length) {
      body.innerHTML = '<tr><td colspan="5" class="empty-table-cell"><div class="empty-state">' +
        '<div class="empty-icon"><img src="svg/discount.png" alt="Offers" style="width:22px;height:22px;vertical-align:middle;" /></div>' +
        '<p>لا توجد حملات بعد — أنشئ أول عرض/حملة خصم</p></div></td></tr>';
      return;
    }
    body.innerHTML = campaigns.map(function (c) {
      const active = c.isActive !== false;
      return '<tr>' +
        '<td><strong>' + escapeHtml(c.name || '') + '</strong></td>' +
        '<td>' + escapeHtml(c.nameAr || '—') + '</td>' +
        '<td><strong style="color:var(--primary);">' + Number(c.discountPercent || 0).toLocaleString('ar-EG') + '%</strong></td>' +
        '<td><span class="badge ' + (active ? 'green-badge' : '') + '" style="' +
          (active ? '' : 'background:rgba(239,68,68,.15);color:#ef4444;') + '">' +
          (active ? 'نشطة' : 'موقوفة') + '</span></td>' +
        '<td style="display:flex;gap:6px;flex-wrap:wrap;">' +
          '<button class="owner-outline-btn" style="padding:6px 10px;font-size:0.78rem;" onclick="openCampaignModal(\'' + c.id + '\')">تعديل</button>' +
          '<button class="owner-outline-btn" style="padding:6px 10px;font-size:0.78rem;" onclick="toggleCampaign(\'' + c.id + '\',' + (!active) + ')">' +
            (active ? 'إيقاف' : 'تفعيل') + '</button>' +
          '<button class="owner-outline-btn" style="padding:6px 10px;font-size:0.78rem;color:var(--danger);border-color:var(--danger);" onclick="deleteCampaign(\'' + c.id + '\')">حذف</button>' +
        '</td>' +
      '</tr>';
    }).join('');
  }

  window.openCampaignModal = function (id) {
    const f = document.getElementById('campaignForm');
    if (!f) return;
    f.reset();
    f.querySelector('[name="campaignId"]').value = '';
    const title = document.getElementById('campaignModalTitle');
    if (id) {
      const c = campaigns.find(x => x.id === id);
      if (!c) return;
      f.querySelector('[name="name"]').value = c.name || '';
      f.querySelector('[name="nameAr"]').value = c.nameAr || '';
      f.querySelector('[name="discountPercent"]').value = c.discountPercent != null ? c.discountPercent : '';
      f.querySelector('[name="isActive"]').value = String(c.isActive !== false);
      f.querySelector('[name="campaignId"]').value = c.id;
      if (title) title.innerHTML = '<img src="svg/discount.png" alt="Edit" style="width:16px;height:16px;vertical-align:middle;margin-left:4px;" /> تعديل الحملة';
    } else if (title) {
      title.innerHTML = '<img src="svg/discount.png" alt="Offer" style="width:16px;height:16px;vertical-align:middle;margin-left:4px;" /> حملة خصم جديدة';
    }
    openModal('campaignModal');
  };

  window.submitCampaign = async function (e) {
    e.preventDefault();
    const f = e.target;
    const id = f.querySelector('[name="campaignId"]').value;
    const payload = {
      name: f.querySelector('[name="name"]').value.trim(),
      nameAr: f.querySelector('[name="nameAr"]').value.trim() || undefined,
      discountPercent: Number(f.querySelector('[name="discountPercent"]').value),
      isActive: f.querySelector('[name="isActive"]').value === 'true',
    };
    if (!payload.name || isNaN(payload.discountPercent)) {
      showToast('اسم الحملة ونسبة الخصم مطلوبان', 'error');
      return;
    }
    try {
      if (id) {
        await call('/discount/campaigns/' + encodeURIComponent(id), {
          method: 'PUT',
          body: JSON.stringify(payload),
        });
        showToast('تم تحديث الحملة', 'success');
      } else {
        await call('/discount/campaigns', {
          method: 'POST',
          body: JSON.stringify(payload),
        });
        showToast('تم إنشاء الحملة', 'success');
      }
      closeModal('campaignModal');
      await loadCampaigns();
    } catch (err) {
      showToast(err.message || 'تعذر حفظ الحملة', 'error');
    }
  };

  window.toggleCampaign = async function (id, activate) {
    try {
      await call('/discount/campaigns/' + encodeURIComponent(id), {
        method: 'PUT',
        body: JSON.stringify({ isActive: activate }),
      });
      showToast(activate ? 'تم تفعيل الحملة' : 'تم إيقاف الحملة', 'success');
      await loadCampaigns();
    } catch (err) {
      showToast(err.message || 'تعذر تنفيذ العملية', 'error');
    }
  };

  window.deleteCampaign = async function (id) {
    if (!confirm('هل تريد حذف هذه الحملة نهائيًا؟')) return;
    try {
      await call('/discount/campaigns/' + encodeURIComponent(id), { method: 'DELETE' });
      showToast('تم حذف الحملة', 'success');
      await loadCampaigns();
    } catch (err) {
      showToast(err.message || 'تعذر حذف الحملة', 'error');
    }
  };

  // ---------- Broadcast offer ----------
  window.submitBroadcast = async function (e) {
    e.preventDefault();
    const f = e.target;
    const payload = {
      title: f.querySelector('[name="title"]').value.trim(),
      body: f.querySelector('[name="body"]').value.trim(),
    };
    const code = f.querySelector('[name="code"]').value.trim();
    if (code) payload.code = code;
    if (!payload.title || !payload.body) {
      showToast('العنوان والمحتوى مطلوبان', 'error');
      return;
    }
    try {
      const res = await call('/discount/offer-broadcast', {
        method: 'POST',
        body: JSON.stringify(payload),
      });
      const count = (res && res.count) || 0;
      showToast('تم نشر العرض لـ ' + Number(count).toLocaleString('ar-EG') + ' متدرب', 'success');
      closeModal('broadcastModal');
      f.reset();
    } catch (err) {
      showToast(err.message || 'تعذر نشر العرض', 'error');
    }
  };

  // ---------- Init ----------
  document.addEventListener('DOMContentLoaded', function () {
    if (!api() || !api().getToken || !api().getToken()) {
      showToast('يرجى تسجيل الدخول أولاً', 'error');
      return;
    }
    loadPackages();
    loadCampaigns();
  });
})();
