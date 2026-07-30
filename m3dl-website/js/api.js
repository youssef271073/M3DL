/**
 * M3DL API Service
 * Connects to the same backend as the mobile application.
 */
const API_BASE = (() => {
  const host = window.location.hostname;
  return (host === 'localhost' || host === '127.0.0.1')
    ? 'http://localhost:5000/api'
    : 'https://api.m3dl.com/api';
})();

const API = {
  async request(endpoint, options = {}) {
    const token = localStorage.getItem('m3dl_token');
    const headers = {
      'Content-Type': 'application/json',
      ...(token ? { Authorization: `Bearer ${token}` } : {}),
      ...options.headers,
    };

    const res = await fetch(`${API_BASE}${endpoint}`, {
      ...options,
      headers,
    });

    const data = await res.json();

    if (!res.ok) {
      const err = new Error(data?.error?.message || data?.message || 'Request failed');
      err.code = data?.error?.code || 'UNKNOWN';
      err.status = res.status;
      throw err;
    }

    return data;
  },

  // Auth
  register(data) {
    return this.request('/auth/register', {
      method: 'POST',
      body: JSON.stringify(data),
    });
  },

  login(data) {
    return this.request('/auth/login', {
      method: 'POST',
      body: JSON.stringify(data),
    });
  },

  verifyEmail(data) {
    return this.request('/auth/verify-email', {
      method: 'POST',
      body: JSON.stringify(data),
    });
  },

  sendVerification(data) {
    return this.request('/auth/send-verification', {
      method: 'POST',
      body: JSON.stringify(data),
    });
  },

  getMe() {
    return this.request('/auth/me');
  },

  forgotPassword(data) {
    return this.request('/auth/forgot-password', {
      method: 'POST',
      body: JSON.stringify(data),
    });
  },

  verifyOtp(data) {
    return this.request('/auth/verify-otp', {
      method: 'POST',
      body: JSON.stringify(data),
    });
  },

  resetPassword(data, token) {
    return this.request('/auth/reset-password', {
      method: 'POST',
      body: JSON.stringify(data),
      headers: { Authorization: `Bearer ${token}` },
    });
  },

  updateProfile(data) {
    return this.request('/auth/profile', {
      method: 'PUT',
      body: JSON.stringify(data),
    });
  },

  // Browse
  browseCoaches(params = {}) {
    const qs = new URLSearchParams(params).toString();
    return this.request(`/browse/coaches${qs ? '?' + qs : ''}`);
  },

  getGyms(params = {}) {
    const qs = new URLSearchParams(params).toString();
    return this.request(`/gyms${qs ? '?' + qs : ''}`);
  },

  getCoachReviews(coachId) {
    return this.request(`/coach-reviews/${coachId}`);
  },

  // Pricing
  calculatePrice(data) {
    return this.request('/pricing/calculate', {
      method: 'POST',
      body: JSON.stringify(data),
    });
  },

  // Notifications
  getMyNotifications() {
    return this.request('/notifications/mine');
  },

  getUnreadCount() {
    return this.request('/notifications/count');
  },

  // Account
  getMySubscription() {
    return this.request('/trainee/subscription');
  },

  getCurrentSubscription() {
    return this.request('/subscriptions/current');
  },

  // ================= CHAT =================
  sendMessage(data) {
    return this.request('/chat/messages', {
      method: 'POST',
      body: JSON.stringify(data),
    });
  },

  getConversations() {
    return this.request('/chat/conversations');
  },

  getConversation(userId, params = {}) {
    const qs = new URLSearchParams(params).toString();
    return this.request(`/chat/conversations/${userId}${qs ? '?' + qs : ''}`);
  },

  deleteMessage(messageId) {
    return this.request(`/chat/messages/${messageId}`, {
      method: 'DELETE',
    });
  },

  // ================= SYSTEM CHAT =================
  getSystemMessages(params = {}) {
    const qs = new URLSearchParams(params).toString();
    return this.request(`/system-chat/messages${qs ? '?' + qs : ''}`);
  },

  markSystemMessagesRead() {
    return this.request('/system-chat/read-all', {
      method: 'PUT',
    });
  },

  getSystemUnreadCount() {
    return this.request('/system-chat/unread-count');
  },

  // ================= ACHIEVEMENTS =================
  getMyAchievements() {
    return this.request('/achievements/mine');
  },

  getAchievementStats() {
    return this.request('/achievements/stats');
  },

  getAchievementById(id) {
    return this.request(`/achievements/${id}`);
  },

  // ================= TIPS =================
  getTips(params = {}) {
    const qs = new URLSearchParams(params).toString();
    return this.request(`/tips${qs ? '?' + qs : ''}`);
  },

  getTipCategories() {
    return this.request('/tips/categories');
  },

  getTipById(id) {
    return this.request(`/tips/${id}`);
  },

  // ================= STREAK =================
  getMyStreak() {
    return this.request('/streak/me');
  },

  getOverallScore() {
    return this.request('/trainee/overall-score');
  },

  // ================= LEADERBOARD =================
  getLeaderboard(params = {}) {
    const qs = new URLSearchParams(params).toString();
    return this.request(`/leaderboard${qs ? '?' + qs : ''}`);
  },

  // ================= TRAINEE SETTINGS =================
  getMySettings() {
    return this.request('/trainee/settings');
  },

  updateSettings(data) {
    return this.request('/trainee/settings', {
      method: 'PUT',
      body: JSON.stringify(data),
    });
  },

  getWaterStatus() {
    return this.request('/trainee/settings/water-status');
  },

  // ================= COACH =================
  getMyCoach() {
    return this.request('/coach/trainees');
  },

  getCurrentPlan() {
    return this.request('/trainee/plan/current');
  },

  // ================= OWNER FINANCIAL (Sprint 17.5) =================
  getOwnerFinancialDashboard(params = {}) {
    const qs = new URLSearchParams(params).toString();
    return this.request(`/owner/financial/dashboard${qs ? '?' + qs : ''}`);
  },

  getOwnerFinancialTransactions(params = {}) {
    const qs = new URLSearchParams(params).toString();
    return this.request(`/owner/financial/transactions${qs ? '?' + qs : ''}`);
  },

  // Super Owner financial (same handler, different scope via role)
  getSuperOwnerFinancialDashboard(params = {}) {
    const qs = new URLSearchParams(params).toString();
    return this.request(`/super-owner/financial/dashboard${qs ? '?' + qs : ''}`);
  },

  getSuperOwnerFinancialTransactions(params = {}) {
    const qs = new URLSearchParams(params).toString();
    return this.request(`/super-owner/financial/transactions${qs ? '?' + qs : ''}`);
  },

  getOwnerFinancialTransaction(id) {
    return this.request(`/owner/financial/transactions/${id}`);
  },

  getSuperOwnerFinancialTransaction(id) {
    return this.request(`/super-owner/financial/transactions/${id}`);
  },

  getSuperOwnerFinancialAnalytics() {
    return this.request('/super-owner/financial/analytics');
  },
};

export default API;
