/**
 * GymBro API client — all dashboard data via http://localhost:5000/api
 * Auth token in localStorage is transport only, not a data store.
 */
(function (global) {
  function getToken() {
    return localStorage.getItem('token') || localStorage.getItem('gymbro_token');
  }

  function getLoginPath(role) {
    const map = {
      trainee: 'login-trainee.html',
      coach: 'login-coach.html',
      owner: 'login-owner.html',
      super_owner: 'login-owner.html',
    };
    return map[role] || 'login-trainee.html';
  }

  async function fetchApi(path, options) {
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
    const body = await res.json().catch(() => ({}));
    if (!res.ok) {
      const err = new Error(body.message || 'Request failed');
      err.status = res.status;
      err.code = body.code;
      throw err;
    }
    return body.data !== undefined ? body.data : body;
  }

  function requireAuth(expectedRole) {
    const token = getToken();
    if (!token) {
      window.location.href = getLoginPath(expectedRole);
      return false;
    }
    return true;
  }

  function setText(id, value) {
    const el = document.getElementById(id);
    if (el) el.textContent = value ?? '--';
  }

  function animateCounter(elementId, targetValue) {
    const element = document.getElementById(elementId);
    if (!element) return;
    const target = Number(targetValue) || 0;
    const duration = 800;
    const startTime = performance.now();
    function update(currentTime) {
      const progress = Math.min((currentTime - startTime) / duration, 1);
      const ease = 1 - (1 - progress) ** 3;
      element.textContent = Math.floor(target * ease).toLocaleString('ar-EG');
      if (progress < 1) requestAnimationFrame(update);
    }
    requestAnimationFrame(update);
  }

  global.GymBroAPI = {
    getToken,
    fetch: fetchApi,
    requireAuth,
    setText,
    animateCounter,
  };
})(typeof window !== 'undefined' ? window : global);
