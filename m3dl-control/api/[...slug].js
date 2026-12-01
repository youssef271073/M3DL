/**
 * The Control API runs as ONE serverless function (Hobby plan caps a
 * deployment at 12 functions; we have14 endpoints).
 *
 *   api/[...slug].js   ->  /api/<anything>  (original URL preserved)
 *
 * Dispatch mirrors dev-server.js exactly, so local and production behave
 * identically. Handlers live in ../lib/handlers (outside api/, so they
 * never become endpoints themselves).
 */
const routes = {
  'POST /api/auth-login': require('../lib/handlers/auth-login'),
  'POST /api/auth-enroll': require('../lib/handlers/auth-enroll'),
  'POST /api/auth-verify': require('../lib/handlers/auth-verify'),
  'POST /api/auth-logout': require('../lib/handlers/auth-logout'),
  'GET /api/auth-session': require('../lib/handlers/auth-session'),
  'GET /api/auth-handoff': require('../lib/handlers/auth-handoff'),
  'GET /api/auth-recovery': require('../lib/handlers/auth-recovery'),
  'POST /api/auth-recovery': require('../lib/handlers/auth-recovery'),
  'GET /api/overview-health': require('../lib/handlers/overview-health'),
  'GET /api/system-flags': require('../lib/handlers/system-flags'),
  'PATCH /api/system-flags': require('../lib/handlers/system-flags'),
  'GET /api/system-maintenance': require('../lib/handlers/system-maintenance'),
  'PUT /api/system-maintenance': require('../lib/handlers/system-maintenance'),
  'GET /api/security-audit': require('../lib/handlers/security-audit'),
  'GET /api/security-sessions': require('../lib/handlers/security-sessions'),
  'DELETE /api/security-sessions': require('../lib/handlers/security-sessions'),
  'POST /api/security-sessions': require('../lib/handlers/security-sessions'),
  'GET /api/deployments': require('../lib/handlers/deployments'),
  'POST /api/deployments': require('../lib/handlers/deployments'),
  'GET /api/logs': require('../lib/handlers/logs'),
};

module.exports = async function handler(req, res) {
  const urlPath = (req.url || '').split('?')[0];

  let h = routes[`${req.method} ${urlPath}`];
  // dynamic sub-paths (e.g. DELETE /api/security-sessions/<jti>,
  // POST /api/deployments/rollback) keep the ORIGINAL req.url so the
  // handler can read its own segment/query.
  if (!h && urlPath.startsWith('/api/security-sessions/')) {
    h = routes[`${req.method} /api/security-sessions`];
  }
  if (!h && urlPath.startsWith('/api/deployments/')) {
    h = routes[`${req.method} /api/deployments`];
  }
  if (!h) {
    res.statusCode = 404;
    res.setHeader('Content-Type', 'application/json; charset=utf-8');
    res.end(JSON.stringify({ success: false, message: 'Not found: ' + req.method + ' ' + urlPath }));
    return;
  }

  try {
    await h(req, res);
  } catch (e) {
    console.error('[api]', req.method, urlPath, '->', e && e.message);
    if (!res.headersSent) {
      res.statusCode = 500;
      res.setHeader('Content-Type', 'application/json; charset=utf-8');
      res.end(JSON.stringify({ success: false, message: 'Server error: ' + (e && e.message) }));
    }
  }
};
