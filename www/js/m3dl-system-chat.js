/**
 * M3DL System Chat - 💪 M3DL permanent conversation
 * System events chat integrated into the main chat
 */
(function (global) {
  function getToken() {
    return localStorage.getItem('token') || localStorage.getItem('m3dl_access_token');
  }

  async function apiFetch(path, options = {}) {
    const token = getToken();
    const res = await fetch(`${API_BASE}${path}`, {
      ...options,
      headers: {
        'Content-Type': 'application/json',
        Accept: 'application/json',
        ...(token ? { Authorization: `Bearer ${token}` } : {}),
        ...(options?.headers || {}),
      },
    });
    const data = await res.json().catch(() => ({}));
    if (!res.ok) throw new Error(data.message || 'Request failed');
    return data.data !== undefined ? data.data : data;
  }

  const SYSTEM_ICONS = {
    weekly_summary: '📊',
    workout_reminder: '⏰',
    coach_accepted: '👨‍🏫',
    subscription_approved: '✅',
    subscription_expiring: '⚠️',
    payment_approved: '💰',
    gym_accepted: '🏋️',
    achievement: '🏆',
    announcement: '📢',
    system: '💪',
    warning: '⚠️',
    info: 'ℹ️',
    success: '🎉',
  };

  class M3DLSystemChat {
    constructor() {
      this.messages = [];
      this.unreadCount = 0;
      this.initialized = false;
    }

    async loadMessages(page = 1) {
      try {
        const result = await apiFetch(`/system-chat/messages?page=${page}&limit=50`);
        this.messages = result.messages || [];
        return result;
      } catch (err) {
        console.error('Failed to load system messages:', err);
        return { messages: [], hasMore: false };
      }
    }

    async getUnreadCount() {
      try {
        const result = await apiFetch('/system-chat/unread-count');
        this.unreadCount = result.count || 0;
        return this.unreadCount;
      } catch (err) {
        console.error('Failed to get unread count:', err);
        return 0;
      }
    }

    async markAllRead() {
      try {
        await apiFetch('/system-chat/read-all', { method: 'PUT' });
        this.unreadCount = 0;
      } catch (err) {
        console.error('Failed to mark all read:', err);
      }
    }

    renderSystemConversationItem(unread) {
      return `
        <div class="chat-list-item system-chat-item" data-system-chat="true">
          <div class="chat-list-item-avatar system-chat-avatar">
            💪
            <span class="chat-status-dot online"></span>
          </div>
          <div class="chat-list-item-content">
            <div class="chat-list-item-name">
              <span>💪 M3DL</span>
              <span class="chat-list-item-time">الآن</span>
            </div>
            <div class="chat-list-item-preview">نظام التطبيق — الإشعارات والأحداث</div>
          </div>
          ${unread > 0 ? `<span class="chat-list-item-badge">${unread}</span>` : ''}
        </div>
      `;
    }

    renderSystemMessage(msg) {
      const icon = msg.icon || SYSTEM_ICONS[msg.type] || '💪';
      const time = msg.createdAt ? new Date(msg.createdAt).toLocaleTimeString('ar-EG', { hour: '2-digit', minute: '2-digit' }) : '';

      let typeClass = 'system-msg-default';
      if (msg.type === 'achievement') typeClass = 'system-msg-achievement';
      else if (msg.type === 'warning' || msg.type === 'subscription_expiring') typeClass = 'system-msg-warning';
      else if (msg.type === 'success' || msg.type === 'payment_approved' || msg.type === 'subscription_approved') typeClass = 'system-msg-success';
      else if (msg.type === 'announcement') typeClass = 'system-msg-announcement';

      return `
        <div class="chat-bubble system-chat-bubble ${typeClass}">
          <div class="system-chat-bubble-header">
            <span class="system-chat-bubble-icon">${icon}</span>
            <span class="system-chat-bubble-type">${this._getTypeLabel(msg.type)}</span>
          </div>
          <div class="system-chat-bubble-text">${this._formatMessage(msg.message)}</div>
          <div class="chat-bubble-meta">
            <span>${time}</span>
            ${msg.isRead ? '<span class="chat-bubble-status">✓ مقروء</span>' : ''}
          </div>
        </div>
      `;
    }

    _getTypeLabel(type) {
      const labels = {
        weekly_summary: 'ملخص أسبوعي',
        workout_reminder: 'تذكير تمرين',
        coach_accepted: 'كوتش',
        subscription_approved: 'اشتراك',
        subscription_expiring: 'اشتراك',
        payment_approved: 'دفع',
        gym_accepted: 'جيم',
        achievement: 'إنجاز',
        announcement: 'إعلان',
        system: 'نظام',
        warning: 'تنبيه',
        info: 'معلومة',
        success: 'تهنئة',
      };
      return labels[type] || 'نظام';
    }

    _formatMessage(msg) {
      if (!msg) return '';
      // Convert markdown-like bold to HTML
      return msg.replace(/\*\*(.*?)\*\*/g, '<strong>$1</strong>')
                .replace(/\n/g, '<br/>');
    }

    renderSystemHeader() {
      return `
        <div class="chat-header">
          <div class="chat-header-avatar" style="background:linear-gradient(135deg,#7c3aed,#6366f1);font-size:20px;">💪</div>
          <div class="chat-header-info">
            <div class="chat-header-name">💪 M3DL</div>
            <div class="chat-header-role">نظام التطبيق</div>
          </div>
          <span class="chat-status-online">نشط</span>
        </div>
      `;
    }

    renderSystemMessagesArea() {
      if (!this.messages.length) {
        return `
          <div class="chat-messages-area" id="systemMessagesArea">
            <div class="chat-empty-state">
              <div style="font-size:48px;margin-bottom:16px;">💪</div>
              <h3>مرحباً بك في M3DL!</h3>
              <p>هنا ستظهر جميع أحداث النظام والإشعارات الهامة</p>
            </div>
          </div>
        `;
      }

      let html = '<div class="chat-messages-area" id="systemMessagesArea">';
      let lastDate = null;

      this.messages.forEach(msg => {
        const msgDate = msg.createdAt ? new Date(msg.createdAt).toLocaleDateString('ar-EG', { weekday: 'long', month: 'short', day: 'numeric' }) : '';
        if (msgDate !== lastDate) {
          lastDate = msgDate;
          html += `<div class="chat-date-separator">${msgDate}</div>`;
        }
        html += this.renderSystemMessage(msg);
      });

      html += '</div>';
      return html;
    }

    initSocketListener(socket) {
      if (!socket) return;
      socket.on('system_message', (msg) => {
        this.messages.push(msg);
        this.unreadCount++;
        // Dispatch custom event for UI update
        window.dispatchEvent(new CustomEvent('m3dl-system-message', { detail: msg }));
      });
    }
  }

  global.M3DLSystemChat = M3DLSystemChat;
  global.m3dlSystemChat = new M3DLSystemChat();
})(typeof window !== 'undefined' ? window : global);