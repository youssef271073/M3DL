// Frontend-only test server. Synthetic Auth/API responses; no imports from app,
// no .env, no DB, no outgoing HTTP. CSP blocks connections outside this server.
const http = require('node:http');
const fs = require('node:fs');
const path = require('node:path');
const root = path.resolve(__dirname, '../../www');
const port = 4601;
let state = { mode: 'ok', requests: [], changes: 0 };
const mime = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.svg': 'image/svg+xml', '.png': 'image/png', '.woff2': 'font/woff2' };
const server = http.createServer(async (req, res) => {
  const pathname = new URL(req.url, `http://127.0.0.1:${port}`).pathname;
  const json = (status, body) => { res.writeHead(status, { 'Content-Type': 'application/json' }); res.end(JSON.stringify(body)); };
  res.setHeader('Content-Security-Policy', "default-src 'self' data:; script-src 'self' 'unsafe-inline'; style-src 'self' 'unsafe-inline'; connect-src 'self'; font-src 'self' data:; img-src 'self' data:");
  if (pathname === '/__test/state') return json(200, state);
  if (pathname === '/__test/browser-tests.js') {
    res.writeHead(200, { 'Content-Type': 'text/javascript' });
    return res.end(fs.readFileSync(path.join(__dirname, 'browser-flows.local.js')));
  }
  if (pathname === '/__test/control') {
    let text = ''; for await (const chunk of req) text += chunk;
    state = { mode: JSON.parse(text || '{}').mode || 'ok', requests: [], changes: 0 };
    return json(200, { ok: true });
  }
  if (pathname === '/js/api-config.js') {
    res.writeHead(200, { 'Content-Type': 'text/javascript' });
    return res.end("const API_BASE = location.origin + '/api'; const SOCKET_BASE = location.origin; window.API_BASE = API_BASE; window.SOCKET_BASE = SOCKET_BASE;");
  }
  if (pathname.startsWith('/api/')) {
    let text = ''; for await (const chunk of req) text += chunk;
    let body; try { body = JSON.parse(text || '{}'); } catch { return json(400, { message: 'JSON only in this fixture' }); }
    state.requests.push({ path: pathname, hasPassword: Boolean(body.password || body.newPassword), hasOtp: Boolean(body.otp), resetAuthorizationCorrect: req.headers.authorization === 'Bearer fixture-reset-token' });
    const success = data => json(200, { success: true, data });
    if (['/api/gyms', '/api/public/gyms'].includes(pathname)) return success([]);
    if (pathname === '/api/auth/register') return json(201, { success: true, data: { requiresEmailVerification: true, token: null, user: { email: body.email, isEmailVerified: false } } });
    if (['/api/auth/send-verification', '/api/auth/forgot-password'].includes(pathname)) {
      if (state.mode === 'send-failure') return json(503, { success: false, message: 'تعذر إرسال الكود — حاول تاني' });
      if (state.mode === 'rate-limit') return json(429, { success: false, message: 'استنى دقيقة وجرب تاني' });
      return success({ sent: true, deliveredByEmail: true });
    }
    if (['/api/auth/verify-otp', '/api/auth/verify-email'].includes(pathname)) {
      if (body.otp !== '123456' || state.mode === 'expired') return json(400, { success: false, message: 'الكود غلط أو انتهت صلاحيته' });
      if (state.mode === 'confirm-failure') return json(503, { success: false, message: 'تعذر تأكيد البريد — اطلب كود جديد' });
      return success(pathname.endsWith('verify-otp') ? { verified: true, resetToken: 'fixture-reset-token' } : { verified: true, token: body.password ? 'fixture-session' : null });
    }
    if (pathname === '/api/auth/reset-password') {
      if (state.mode === 'reset-failure') return json(503, { success: false, message: 'تعذر تغيير كلمة السر' });
      if (req.headers.authorization !== 'Bearer fixture-reset-token') return json(400, { success: false, message: 'رمز غير صالح' });
      state.changes++; return success({ passwordChanged: true });
    }
    if (pathname === '/api/auth/login') return success({ token: 'fixture-session', user: { role: 'trainee' } });
    return json(404, { success: false, message: 'Not implemented in isolated browser fixture' });
  }
  const file = path.resolve(root, '.' + decodeURIComponent(pathname === '/' ? '/forgot-password.html' : pathname));
  if (!file.startsWith(root + path.sep)) return json(403, {});
  try {
    const data = fs.readFileSync(file);
    res.writeHead(200, { 'Content-Type': mime[path.extname(file)] || 'application/octet-stream' });
    res.end(data);
  } catch { json(404, {}); }
});
server.listen(port, '127.0.0.1', () => console.log(`Isolated browser fixture: http://127.0.0.1:${port}`));
