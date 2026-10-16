/**
 * M3DL Store Module — shared frontend helpers (trainee + super owner).
 * Load after js/api-config.js and js/m3dl-api.js.
 */
(function (global) {
  'use strict';

  var STATUS_LABELS = {
    order: {
      pending: 'قيد الانتظار',
      paid: 'مدفوع',
      processing: 'قيد التجهيز',
      completed: 'مكتمل',
      cancelled: 'ملغي',
      failed: 'فاشل',
    },
    payment: {
      pending: 'في انتظار الدفع',
      submitted: 'تم إرسال بيانات الدفع',
      paid: 'مدفوع',
      failed: 'فشل الدفع',
      refunded: 'مسترجع',
    },
  };

  function formatPrice(n, currency) {
    var v = Number(n) || 0;
    var formatted = v.toLocaleString('en-EG', {
      minimumFractionDigits: v % 1 ? 2 : 0,
      maximumFractionDigits: 2,
    });
    return (currency && currency !== 'EGP' ? currency + ' ' : '') + formatted + (currency === 'EGP' || !currency ? ' ج.م' : '');
  }

  function statusLabel(kind, value) {
    var map = STATUS_LABELS[kind] || {};
    return map[value] || value || '—';
  }

  function statusClass(value) {
    return String(value || '').toLowerCase();
  }

  function escapeHtml(str) {
    return String(str == null ? '' : str)
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;')
      .replace(/'/g, '&#39;');
  }

  function showToast(message, type) {
    var existing = document.querySelector('.store-toast');
    if (existing) existing.remove();
    var toast = document.createElement('div');
    toast.className = 'store-toast ' + (type || '');
    toast.textContent = message;
    document.body.appendChild(toast);
    requestAnimationFrame(function () { toast.classList.add('show'); });
    setTimeout(function () {
      toast.classList.remove('show');
      setTimeout(function () { toast.remove(); }, 300);
    }, 3000);
  }

  function imageOrPlaceholder(src, alt) {
    if (src && src.indexOf('http') === 0) return src;
    if (src && src.indexOf('/uploads/') === 0) return src;
    return 'svg/package.png';
  }

  function formatDate(iso) {
    if (!iso) return '—';
    try {
      return new Date(iso).toLocaleString('ar-EG', {
        year: 'numeric',
        month: 'short',
        day: 'numeric',
        hour: '2-digit',
        minute: '2-digit',
      });
    } catch (e) {
      return String(iso);
    }
  }

  function generateIdempotencyKey() {
    return 'store-' + Date.now() + '-' + Math.random().toString(36).slice(2, 10);
  }

  global.M3DLStore = {
    formatPrice: formatPrice,
    statusLabel: statusLabel,
    statusClass: statusClass,
    escapeHtml: escapeHtml,
    showToast: showToast,
    imageOrPlaceholder: imageOrPlaceholder,
    formatDate: formatDate,
    generateIdempotencyKey: generateIdempotencyKey,
  };
})(typeof window !== 'undefined' ? window : global);