/**
 * Local dev runner for the Command Center:
 *   node dev-server.js   ->  http://127.0.0.1:8123
 * Serves public/ AND mounts the Control API in-process (same handlers that
 * Vercel runs as serverless functions), so nothing shows "failed to fetch".
 *
 * Loads the core backend .env for DATABASE_URL / SUPABASE_* / secrets, and
 * falls back to a local CONTROL_SESSION_SECRET when unset.
 */
const http = require('http');
const fs = require('fs');
const path = require('path');

// ---- env ----
const envPath = path.join(__dirname, '../m3dl-backend/.env');
if (fs.existsSync(envPath)) {
  fs.readFileSync(envPath, 'utf8').split(/\r?\n/).forEach((line) => {
    const m = line.match(/^\s*([A-Z0-9_]+)\s*=\s*(.*)\s*$/);
    if (m && process.env[m[1]] === undefined) process.env[m[1]] = m[2].replace(/^["']|["']$/g, '');
  });
}
process.env.CONTROL_SESSION_SECRET =
  process.env.CONTROL_SESSION_SECRET || 'local-control-secret-0123456789abcdef';

const PUBLIC = path.join(__dirname, 'public');
// NOTE: do NOT read generic PORT here - the core backend's .env sets PORT=5000
// and would collide with the running core server. CC_PORT is control-specific.
const PORT = Number(process.env.CC_PORT) || 8123;
const MIME = {
  '.html': 'text/html; charset=utf-8', '.css': 'text/css', '.js': 'text/javascript',
  '.png': 'image/png', '.svg': 'image/svg+xml', '.json': 'application/json', '.ico': 'image/x-icon',
};

// ---- Control API handlers (exactly what Vercel would run) ----
const apiRoutes = {
  'POST /api/auth-login': require('./lib/handlers/auth-login'),
  'POST /api/auth-enroll': require('./lib/handlers/auth-enroll'),
  'POST /api/auth-verify': require('./lib/handlers/auth-verify'),
  'POST /api/auth-logout': require('./lib/handlers/auth-logout'),
  'GET /api/auth-session': require('./lib/handlers/auth-session'),
  'GET /api/auth-handoff': require('./lib/handlers/auth-handoff'),
  'GET /api/auth-recovery': require('./lib/handlers/auth-recovery'),
  'POST /api/auth-recovery': require('./lib/handlers/auth-recovery'),
  'GET /api/overview-health': require('./lib/handlers/overview-health'),
  'GET /api/system-flags': require('./lib/handlers/system-flags'),
  'PATCH /api/system-flags': require('./lib/handlers/system-flags'),
  'GET /api/system-maintenance': require('./lib/handlers/system-maintenance'),
  'PUT /api/system-maintenance': require('./lib/handlers/system-maintenance'),
  'GET /api/security-audit': require('./lib/handlers/security-audit'),
  'GET /api/security-sessions': require('./lib/handlers/security-sessions'),
  'DELETE /api/security-sessions': require('./lib/handlers/security-sessions'),
  'POST /api/security-sessions': require('./lib/handlers/security-sessions'),
  'GET /api/deployments': require('./lib/handlers/deployments'),
  'POST /api/deployments': require('./lib/handlers/deployments'),
  'GET /api/logs': require('./lib/handlers/logs'),
};

const server = http.createServer((req, res) => {
  const urlPath = req.url.split('?')[0];

  if (urlPath.startsWith('/api/')) {
    let handler = apiRoutes[`${req.method} ${urlPath}`];
    // dynamic sub-paths (e.g. DELETE /api/security-sessions/<jti>)
    if (!handler && urlPath.startsWith('/api/security-sessions/')) {
      handler = apiRoutes[`${req.method} /api/security-sessions`];
    }
    if (!handler && urlPath.startsWith('/api/deployments/')) {
      handler = apiRoutes[`${req.method} /api/deployments`];
    }
    if (!handler) {
      res.statusCode = 404;
      res.setHeader('Content-Type', 'application/json; charset=utf-8');
      res.end(JSON.stringify({ success: false, message: 'Not found: ' + req.method + ' ' + urlPath }));
      return;
    }
    Promise.resolve()
      .then(() => handler(req, res))
      .catch((e) => {
        console.error('[api]', req.method, urlPath, '->', e && e.message);
        if (!res.headersSent) {
          res.statusCode = 500;
          res.setHeader('Content-Type', 'application/json; charset=utf-8');
          res.end(JSON.stringify({ success: false, message: 'Server error: ' + (e && e.message) }));
        }
      });
    return;
  }

  let p = urlPath === '/' ? '/index.html' : urlPath;
  const file = path.normalize(path.join(PUBLIC, p));
  if (!file.startsWith(PUBLIC)) { res.statusCode = 403; return res.end('forbidden'); }
  fs.readFile(file, (err, data) => {
    if (err) { res.statusCode = 404; return res.end('not found'); }
    res.writeHead(200, { 'Content-Type': MIME[path.extname(file).toLowerCase()] || 'application/octet-stream' });
    res.end(data);
  });
});

server.listen(PORT, '127.0.0.1', () => {
  console.log('──────────────────────────────────────────────');
  console.log('  M3DL Command Center (local dev)');
  console.log('  ➜  http://127.0.0.1:' + PORT);
  console.log('  API + UI in one process — no "failed to fetch".');
  console.log('  Login: your Super Owner email/password + TOTP.');
  console.log('──────────────────────────────────────────────');
});
