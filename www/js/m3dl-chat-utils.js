/**
 * M3DL Chat Shared Utilities
 * Extracted from m3dl-chat.js and m3dl-owner-chat.js to eliminate duplication.
 * 
 * Provides:
 *   getToken()
 *   getCurrentUser()
 *   getSocketUrl()
 *   formatTime(dateStr)
 *   formatDate(dateStr)
 *   formatPreview(text)
 *   getTimeAgo(dateStr)
 *   apiFetch(path, options)
 *   connectSocket(token, options)
 */
(function (global) {
  'use strict';

  function getToken() {
    return localStorage.getItem('token') || localStorage.getItem('m3dl_access_token');
  }

  function getCurrentUser() {
    const raw = localStorage.getItem('user') || localStorage.getItem('m3dl_user');
    if (!raw) return null;
    try {
      const parsed = JSON.parse(raw);
      return parsed.user || parsed;
    } catch {
      return null;
    }
  }

  function getSocketUrl() {
    if (typeof SOCKET_BASE !== 'undefined') return SOCKET_BASE;
    if (typeof API_BASE !== 'undefined') return API_BASE.replace(/\/api\/?$/, '');
    return 'http://localhost:5000';
  }

  function formatTime(dateStr) {
    if (!dateStr) return '';
    const d = new Date(dateStr);
    if (Number.isNaN(d.getTime())) return '';
    return d.toLocaleTimeString('ar-EG', { hour: '2-digit', minute: '2-digit' });
  }

  function formatDate(dateStr) {
    if (!dateStr) return '';
    const d = new Date(dateStr);
    if (Number.isNaN(d.getTime())) return '';
    const today = new Date();
    const yesterday = new Date(today);
    yesterday.setDate(yesterday.getDate() - 1);
    if (d.toDateString() === today.toDateString()) return 'اليوم';
    if (d.toDateString() === yesterday.toDateString()) return 'أمس';
    return d.toLocaleDateString('ar-EG', { weekday: 'long', month: 'short', day: 'numeric' });
  }

  function formatPreview(text) {
    if (!text) return 'لا توجد رسائل بعد';
    return text.length > 40 ? text.slice(0, 40) + '…' : text;
  }

  function getTimeAgo(dateStr) {
    if (!dateStr) return '';
    const now = new Date();
    const date = new Date(dateStr);
    const diff = Math.floor((now - date) / 1000);
    if (diff < 60) return 'الآن';
    if (diff < 3600) return 'منذ ' + Math.floor(diff / 60) + ' د';
    if (diff < 86400) return 'منذ ' + Math.floor(diff / 3600) + ' س';
    if (diff < 604800) return 'منذ ' + Math.floor(diff / 86400) + ' ي';
    return date.toLocaleDateString('ar-EG');
  }

  async function apiFetch(path, options) {
    const token = getToken();
    const res = await fetch((typeof API_BASE !== 'undefined' ? API_BASE : 'http://localhost:5000/api') + path, {
      ...options,
      headers: {
        'Content-Type': 'application/json',
        Accept: 'application/json',
        ...(token ? { Authorization: 'Bearer ' + token } : {}),
        ...(options?.headers || {}),
      },
    });
    const data = await res.json().catch(() => ({}));
    if (!res.ok) {
      throw new Error(data.message || 'Request failed');
    }
    return data;
  }

  function connectSocket(token, eventHandlers) {
    if (typeof io === 'undefined') {
      console.warn('Socket.IO client not loaded');
      return null;
    }

    const socket = io(getSocketUrl(), {
      auth: { token },
      transports: ['websocket', 'polling'],
      reconnection: true,
      reconnectionAttempts: 10,
      reconnectionDelay: 1000,
      reconnectionDelayMax: 5000,
      timeout: 20000,
    });

    if (eventHandlers) {
      Object.keys(eventHandlers).forEach(event => {
        socket.on(event, eventHandlers[event]);
      });
    }

    return socket;
  }

  // Expose
  global.M3DLChatUtils = {
    getToken,
    getCurrentUser,
    getSocketUrl,
    formatTime,
    formatDate,
    formatPreview,
    getTimeAgo,
    apiFetch,
    connectSocket,
  };
})(typeof window !== 'undefined' ? window : global);