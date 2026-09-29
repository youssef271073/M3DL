/* ============================================
   M3DL — Terms & Conditions Agreement Component
   Reusable across all registration pages
   ============================================ */

(function() {
  'use strict';

  // ---- State ----
  let termsAccepted = false;
  const STORAGE_KEY = 'm3dl_terms_accepted';

  // ---- Init ----
  function initTermsAgreement() {
    const section = document.getElementById('agreementSection');
    if (!section) return;

    const checkbox = document.getElementById('termsCheckbox');
    const createBtn = document.getElementById('createBtn');
    const helper = document.getElementById('agreementHelper');
    const termsLink = document.getElementById('termsLink');
    const modalOverlay = document.getElementById('termsModal');
    const modalClose = document.getElementById('termsModalClose');
    const modalAgree = document.getElementById('termsModalAgree');
    const visual = document.querySelector('.checkbox-visual');

    // Restore from localStorage
    const saved = localStorage.getItem(STORAGE_KEY);
    if (saved === 'true') {
      checkbox.checked = true;
      termsAccepted = true;
      updateButtonState(createBtn, true);
    }

    // ---- Checkbox change ----
    checkbox.addEventListener('change', function() {
      termsAccepted = this.checked;
      localStorage.setItem(STORAGE_KEY, this.checked ? 'true' : 'false');
      updateButtonState(createBtn, this.checked);
      section.classList.remove('error');
      helper.classList.remove('show');
    });

    // ---- Ripple effect on click ----
    document.querySelector('.agreement-checkbox').addEventListener('click', function(e) {
      const visual = this.querySelector('.checkbox-visual');
      if (visual) {
        visual.classList.remove('ripple');
        void visual.offsetWidth;
        visual.classList.add('ripple');
      }
    });

    // ---- Open Terms Modal ----
    termsLink.addEventListener('click', function(e) {
      e.preventDefault();
      openTermsModal(modalOverlay);
    });

    // ---- Close Modal ----
    modalClose.addEventListener('click', function() {
      closeTermsModal(modalOverlay);
    });

    modalOverlay.addEventListener('click', function(e) {
      if (e.target === modalOverlay) {
        closeTermsModal(modalOverlay);
      }
    });

    document.addEventListener('keydown', function(e) {
      if (e.key === 'Escape' && modalOverlay.classList.contains('show')) {
        closeTermsModal(modalOverlay);
      }
    });

    // ---- Agree from Modal ----
    modalAgree.addEventListener('click', function() {
      checkbox.checked = true;
      termsAccepted = true;
      localStorage.setItem(STORAGE_KEY, 'true');
      updateButtonState(createBtn, true);
      section.classList.remove('error');
      helper.classList.remove('show');
      closeTermsModal(modalOverlay);
    });

    // ---- Initial button state ----
    updateButtonState(createBtn, checkbox.checked);
  }

  // ---- Update button state ----
  function updateButtonState(btn, enabled) {
    if (!btn) return;
    if (enabled) {
      btn.disabled = false;
    } else {
      btn.disabled = true;
    }
  }

  // ---- Open modal ----
  function openTermsModal(overlay) {
    overlay.classList.add('show');
    document.body.style.overflow = 'hidden';
  }

  // ---- Close modal ----
  function closeTermsModal(overlay) {
    overlay.classList.remove('show');
    document.body.style.overflow = '';
  }

  // ---- Validate before submit ----
  function validateTermsAgreement() {
    const section = document.getElementById('agreementSection');
    const checkbox = document.getElementById('termsCheckbox');
    const helper = document.getElementById('agreementHelper');
    const visual = document.querySelector('.agreement-checkbox');

    if (!checkbox || !checkbox.checked) {
      section.classList.add('error');
      helper.classList.add('show');
      if (visual) {
        visual.classList.remove('shake');
        void visual.offsetWidth;
        visual.classList.add('shake');
      }
      if (navigator.vibrate) navigator.vibrate([50, 100, 50]);
      return false;
    }
    return true;
  }

  // ---- Expose globally ----
  window.initTermsAgreement = initTermsAgreement;
  window.validateTermsAgreement = validateTermsAgreement;

  // Auto-init on DOM ready
  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', initTermsAgreement);
  } else {
    initTermsAgreement();
  }
})();