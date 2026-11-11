/**
 * معضل API client — all dashboard data via http://localhost:5000/api
 * Auth token in localStorage is transport only, not a data store.
 */
(function (global) {
  function getToken() {
    return localStorage.getItem('token') || localStorage.getItem('m3dl_access_token');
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

  async function fetchApi(path, options = {}) {
    const token = getToken();
    const timeout = options.timeout || 15000;
    const controller = new AbortController();
    const id = setTimeout(() => controller.abort(), timeout);

    try {
      const res = await fetch(`${API_BASE}${path}`, {
        ...options,
        signal: controller.signal,
        headers: {
          'Content-Type': 'application/json',
          Accept: 'application/json',
          ...(token ? { Authorization: `Bearer ${token}` } : {}),
          ...(options?.headers || {}),
        },
      });
      clearTimeout(id);

      const body = await res.json().catch(() => ({}));

      if (!res.ok) {
        if (res.status >= 500) {
          const err = new Error(body.message || 'Server error');
          err.status = res.status;
          throw err; // Keep throw for system errors
        }
        
        // Business failures (400, 401, 403, 404, etc)
        const errorObj = {
          success: false,
          data: null,
          error: {
            code: body.code || 'HTTP_ERROR',
            message: body.message || 'حدث خطأ',
            status: res.status
          }
        };

        if (res.status === 401 || errorObj.error.code === 'TOKEN_EXPIRED') {
          // Only tear the session down when we actually SENT a token and the
          // server rejected it. Calls made without a session (public pages,
          // login forms) must not bounce the visitor out of the page they
          // just opened - that produced the login-page flash loop.
          const hadToken = !!(localStorage.getItem('token') || localStorage.getItem('m3dl_access_token'));
          if (hadToken) {
            localStorage.removeItem('token');
            localStorage.removeItem('m3dl_access_token');
            // Go to THIS member's role login page - index.html re-routes by
            // the cached role and flashed the dashboard before settling.
            const loginFor = {
              trainee: 'login-trainee.html',
              coach: 'login-coach.html',
              owner: 'login-owner.html',
              super_owner: 'login-owner.html',
            };
            let roleLogin = 'index.html';
            try {
              const cachedRole = localStorage.getItem('m3dl_user_role');
              if (cachedRole && loginFor[cachedRole]) roleLogin = loginFor[cachedRole];
            } catch (e) { /* ignore */ }
            setTimeout(() => { window.location.href = roleLogin; }, 1500);
          }
        }

        return errorObj; // Safe return
      }

      // Preserve pagination meta on the payload (non-enumerable, see attachMeta).
      return attachMeta(body.data !== undefined ? body.data : body, body);
    } catch (err) {
      clearTimeout(id);
      
      // If we threw it intentionally (status 500), re-throw
      if (err.status >= 500 || (err instanceof TypeError && err.message !== 'Failed to fetch')) {
        throw err;
      }

      // Network or Abort errors -> Safe response
      const isAbort = err.name === 'AbortError';
      return {
        success: false,
        data: null,
        error: {
          code: isAbort ? 'TIMEOUT' : 'NETWORK_ERROR',
          message: isAbort ? 'انتهى وقت الاتصال بالخادم' : 'تعذر الاتصال بالخادم. يرجى التحقق من الشبكة.'
        }
      };
    }
  }

  /**
   * Envelope variant of fetch() for pages written against the
   * `{ success, data, error, meta, pagination }` contract (the M3DL Store pages).
   *
   * fetchApi() resolves to the RAW `data` payload on success and to
   * `{ success:false, data:null, error:{...} }` on business/network failures —
   * the convention most (older) pages consume directly (e.g. `me.user`).
   * The Store pages instead check `res.success` / read `res.data` / `res.error`
   * on every call, so they need successes normalized into that envelope while
   * failures pass through untouched. The non-enumerable `meta` / `pagination`
   * props parked on the payload by attachMeta() are re-exposed on the envelope
   * (store pages read `res.meta.total` for pagination).
   *
   * Old pages keep calling fetch() — do NOT change one to the other.
   */
  async function fetchEnvelope(path, options = {}) {
    const payload = await fetchApi(path, options);
    // fetchApi's failure shape already matches the envelope — pass it through.
    if (payload && typeof payload === 'object' && payload.success === false && payload.error) {
      return payload;
    }
    const envelope = { success: true, data: payload };
    if (payload && typeof payload === 'object') {
      for (const key of ['meta', 'pagination']) {
        if (payload[key] !== undefined) {
          Object.defineProperty(envelope, key, {
            value: payload[key], enumerable: false, writable: true, configurable: true,
          });
        }
      }
    }
    return envelope;
  }

  /**
   * Preserve pagination metadata on the resolved payload WITHOUT changing the
   * payload's shape. Attached as non-enumerable props so:
   *   - `res.meta` / `res.pagination` are readable by pages that need paging,
   *   - JSON.stringify(res), display loops and spread logic stay untouched
   *     (Meta props never leak into stringified data or UI rendering).
   */
  function attachMeta(target, body) {
    if (!target || typeof target !== 'object') return target;
    const meta = body && body.meta ? body.meta : null;
    const pagination = body && body.pagination ? body.pagination : null;
    if (meta) Object.defineProperty(target, 'meta', { value: meta, enumerable: false, writable: true });
    if (pagination) Object.defineProperty(target, 'pagination', { value: pagination, enumerable: false, writable: true });
    return target;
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

  global.M3DLAPI = {
    getToken,
    fetch: fetchApi,
    fetchEnvelope,
    requireAuth,
    setText,
    animateCounter,
  };
})(typeof window !== 'undefined' ? window : global);
