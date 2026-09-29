/**
 * M3DL Animated Password Visibility Toggle
 * Smooth SVG animation between eye and eye-slash states
 * Duration: 175ms
 */
(function() {
  'use strict';

  // SVG for eye (visible state)
  const EYE_SVG = '<svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" class="pw-eye-icon"><path d="M1 12s4-8 11-8 11 8 11 8-4 8-11 8-11-8-11-8z"/><circle cx="12" cy="12" r="3"/></svg>';

  // SVG for eye-off (hidden state)
  const EYE_OFF_SVG = '<svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" class="pw-eye-icon"><path d="M17.94 17.94A10.07 10.07 0 0 1 12 20c-7 0-11-8-11-8a18.45 18.45 0 0 1 5.06-5.94"/><path d="M9.9 4.24A9.12 9.12 0 0 1 12 4c7 0 11 8 11 8a18.5 18.5 0 0 1-2.16 3.19"/><line x1="1" y1="1" x2="23" y2="23"/><path d="M14.12 14.12a3 3 0 1 1-4.24-4.24"/></svg>';

  function createToggleButton(inputId) {
    const input = document.getElementById(inputId);
    if (!input) return;

    // Check if toggle already exists
    const existing = input.parentElement.querySelector('.pw-toggle-btn');
    if (existing) return;

    const btn = document.createElement('button');
    btn.type = 'button';
    btn.className = 'pw-toggle-btn';
    btn.setAttribute('aria-label', 'إظهار كلمة السر');
    btn.innerHTML = EYE_OFF_SVG;
    btn.style.cssText = `
      position: absolute;
      left: 8px;
      top: 50%;
      transform: translateY(-50%);
      background: none;
      border: none;
      cursor: pointer;
      padding: 4px;
      color: var(--muted, #64748b);
      display: flex;
      align-items: center;
      justify-content: center;
      z-index: 2;
      transition: color 0.175s ease;
    `;

    let isVisible = false;

    btn.addEventListener('click', function(e) {
      e.preventDefault();
      isVisible = !isVisible;
      input.type = isVisible ? 'text' : 'password';
      btn.setAttribute('aria-label', isVisible ? 'إخفاء كلمة السر' : 'إظهار كلمة السر');

      // Animate: fade out, swap, fade in
      const icon = this.querySelector('.pw-eye-icon');
      if (icon) {
        icon.style.transition = 'opacity 0.175s ease, transform 0.175s ease';
        icon.style.opacity = '0';
        icon.style.transform = 'scale(0.7)';

        setTimeout(() => {
          this.innerHTML = isVisible ? EYE_SVG : EYE_OFF_SVG;
          const newIcon = this.querySelector('.pw-eye-icon');
          if (newIcon) {
            newIcon.style.transition = 'opacity 0.175s ease, transform 0.175s ease';
            newIcon.style.opacity = '0';
            newIcon.style.transform = 'scale(0.7)';
            requestAnimationFrame(() => {
              newIcon.style.opacity = '1';
              newIcon.style.transform = 'scale(1)';
            });
          }
          btn.style.color = isVisible ? 'var(--primary, #2563eb)' : 'var(--muted, #64748b)';
        }, 175);
      }
    });

    // Ensure input-wrap has position relative
    const wrap = input.parentElement;
    if (getComputedStyle(wrap).position === 'static') {
      wrap.style.position = 'relative';
    }

    // Add padding to input so text doesn't overlap button
    const currentPadding = getComputedStyle(input).paddingLeft || getComputedStyle(input).paddingRight;
    if (document.dir === 'rtl') {
      input.style.paddingLeft = '36px';
    } else {
      input.style.paddingRight = '36px';
    }

    wrap.appendChild(btn);
  }

  // Auto-init: find all password inputs with toggle-password buttons and replace them
  function autoInit() {
    document.querySelectorAll('input[type="password"]').forEach(input => {
      const id = input.id;
      if (!id) return;
      // Remove old toggle buttons
      const oldBtn = input.parentElement.querySelector('.toggle-password');
      if (oldBtn) oldBtn.remove();
      createToggleButton(id);
    });
  }

  // Run on DOM ready and after dynamic content loads
  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', autoInit);
  } else {
    autoInit();
  }

  // Expose for dynamic forms
  window.M3DLPasswordToggle = {
    init: autoInit,
    createToggle: createToggleButton,
  };
})();