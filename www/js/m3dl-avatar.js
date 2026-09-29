/**
 * M3DL Reusable Avatar Component
 * 
 * Usage:
 *   <div class="m3dl-avatar" data-user-id="xxx" data-name="أحمد" data-avatar-url="https://..." data-size="small|medium|large"></div>
 * 
 * Or programmatically:
 *   M3DLAvatar.render(containerElement, { userId, name, avatarUrl, size })
 * 
 * Rules:
 *   - If avatarUrl exists → display the image
 *   - Otherwise → generate an avatar using the first character of the name
 *   - Avatar is circular with consistent background color (based on userId hash)
 *   - White letter, always consistent
 */
(function (global) {
  'use strict';

  // Consistent color palette based on userId hash
  const AVATAR_COLORS = [
    '#2563eb', '#16a34a', '#dc2626', '#f59e0b', '#8b5cf6',
    '#ec4899', '#14b8a6', '#f97316', '#6366f1', '#84cc16',
    '#06b6d4', '#d946ef', '#10b981', '#e11d48', '#0ea5e9',
    '#a855f7', '#22c55e', '#ef4444', '#eab308', '#3b82f6',
  ];

  const SIZES = {
    small: { dimension: 32, fontSize: '13px' },
    medium: { dimension: 40, fontSize: '16px' },
    large: { dimension: 56, fontSize: '22px' },
    xlarge: { dimension: 80, fontSize: '32px' },
  };

  /**
   * Get a consistent color index from a user ID
   */
  function getColorIndex(userId) {
    if (!userId) return 0;
    let hash = 0;
    for (let i = 0; i < userId.length; i++) {
      hash = ((hash << 5) - hash) + userId.charCodeAt(i);
      hash |= 0;
    }
    return Math.abs(hash) % AVATAR_COLORS.length;
  }

  /**
   * Get the first displayable character from a name
   * Handles Arabic, English, and mixed text
   */
  function getFirstChar(name) {
    if (!name || name.trim().length === 0) return '?';
    const trimmed = name.trim();
    // Return the first character (handles Arabic properly)
    return trimmed.charAt(0);
  }

  /**
   * Create an avatar HTML element
   */
  function createAvatarElement(options = {}) {
    const {
      userId = '',
      name = '?',
      avatarUrl = null,
      size = 'medium',
      className = '',
      lazyLoad = false,
    } = options;

    const sizeConfig = SIZES[size] || SIZES.medium;
    const dimension = sizeConfig.dimension;
    const fontSize = sizeConfig.fontSize;
    const firstChar = getFirstChar(name);
    const colorIndex = getColorIndex(userId);
    const bgColor = AVATAR_COLORS[colorIndex];

    const wrapper = document.createElement('div');
    wrapper.className = `m3dl-avatar m3dl-avatar-${size} ${className}`.trim();
    wrapper.style.cssText = `
      width: ${dimension}px;
      height: ${dimension}px;
      min-width: ${dimension}px;
      border-radius: 50%;
      overflow: hidden;
      display: inline-flex;
      align-items: center;
      justify-content: center;
      position: relative;
      flex-shrink: 0;
    `;

    if (avatarUrl) {
      // Profile picture exists
      const img = document.createElement('img');
      img.src = avatarUrl;
      img.alt = name;
      img.style.cssText = `
        width: 100%;
        height: 100%;
        object-fit: cover;
        border-radius: 50%;
      `;
      if (lazyLoad) {
        img.loading = 'lazy';
      }
      img.onerror = function () {
        // Fallback to generated avatar on image load error
        this.style.display = 'none';
        renderInitials(wrapper, firstChar, bgColor, dimension, fontSize);
      };
      wrapper.appendChild(img);
    } else {
      // Generate avatar with initial
      renderInitials(wrapper, firstChar, bgColor, dimension, fontSize);
    }

    return wrapper;
  }

  function renderInitials(wrapper, firstChar, bgColor, dimension, fontSize) {
    wrapper.innerHTML = '';
    wrapper.style.backgroundColor = bgColor;
    const span = document.createElement('span');
    span.textContent = firstChar;
    span.style.cssText = `
      color: #ffffff;
      font-size: ${fontSize};
      font-weight: 700;
      line-height: 1;
      user-select: none;
      font-family: 'Segoe UI', Tahoma, Geneva, Verdana, sans-serif;
    `;
    wrapper.appendChild(span);
  }

  /**
   * Render avatar into a container
   */
  function render(container, options = {}) {
    if (!container) return null;
    const avatarEl = createAvatarElement(options);
    container.appendChild(avatarEl);
    return avatarEl;
  }

  /**
   * Auto-initialize all avatar placeholders in the DOM
   */
  function autoInit() {
    document.querySelectorAll('.m3dl-avatar-placeholder').forEach((el) => {
      const userId = el.getAttribute('data-user-id') || '';
      const name = el.getAttribute('data-name') || '?';
      const avatarUrl = el.getAttribute('data-avatar-url') || null;
      const size = el.getAttribute('data-size') || 'medium';
      const lazy = el.getAttribute('data-lazy') === 'true';

      const avatarEl = createAvatarElement({
        userId,
        name,
        avatarUrl: avatarUrl === 'null' || !avatarUrl ? null : avatarUrl,
        size,
        lazyLoad: lazy,
      });

      el.parentNode.replaceChild(avatarEl, el);
    });
  }

  /**
   * Get the constant color for a user (for use outside the component)
   */
  function getUserColor(userId) {
    return AVATAR_COLORS[getColorIndex(userId)];
  }

  // Export
  const M3DLAvatar = {
    createAvatarElement,
    render,
    autoInit,
    getUserColor,
    AVATAR_COLORS,
    SIZES,
  };

  global.M3DLAvatar = M3DLAvatar;

  // Auto-init on DOMContentLoaded
  if (typeof document !== 'undefined') {
    if (document.readyState === 'loading') {
      document.addEventListener('DOMContentLoaded', autoInit);
    } else {
      autoInit();
    }
  }
})(typeof window !== 'undefined' ? window : global);