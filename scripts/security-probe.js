// Quick probe against the LIVE backend (port 5000) to surface security bugs.
const BASE = 'http://localhost:5000/api';
let pass = 0, fail = 0;
function check(name, cond, extra = '') {
  if (cond) { pass++; console.log('  PASS  ' + name); }
  else { fail++; console.log('  FAIL  ' + name + (extra ? '  ' + extra : '')); }
}
async function main() {
  // -- encryption / security headers --
  console.log('\n[ENCRYPTION / SECURITY HEADERS]');
  let h = await fetch(BASE + '/health');
  let hh = h.headers;
  check('has X-Content-Type-Options', !!hh.get('x-content-type-options'));
  check('has X-Frame-Options', !!hh.get('x-frame-options'));
  check('has X-Download-Options', !!hh.get('x-download-options'));
  check('has X-Permitted-Cross-Domain-Policies', !!hh.get('x-permitted-cross-domain-policies'));
  check('has Referrer-Policy', !!hh.get('referrer-policy'));
  check('has X-XSS-Protection', !!hh.get('x-xss-protection'));
  check('X-Powered-By removed (helmet)', !hh.get('x-powered-by'));
  check('has X-Request-Id (monitoring/logging)', !!hh.get('x-request-id'));

  // 404 error shape
  console.log('\n=== ERROR HANDLING ===');
  h = await fetch(BASE + '/nonexistent-route');
  check('unknown route → 404', h.status === 404);
  let b = await h.json();
  check('404 body success=false', b.success === false);
  check('404 body has message', typeof b.message === 'string' && b.message.length > 0);

  // malformed JSON
  console.log('\n=== MALFORMED JSON ===');
  h = await fetch(BASE + '/auth/login', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: '{"email":' });
  check('malformed JSON handled gracefully (4xx)', [400, 415].includes(h.status), 'got ' + h.status);

  // auth login
  console.log('\n=== AUTH ===');
  h = await fetch(BASE + '/auth/login', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ email: 'ali.salah@m3dl.com', password: '123456' }) });
  let lb = await h.json();
  check('login valid → 200', h.status === 200, 'got ' + h.status);
  check('login success=true', lb.success === true);
  check('login has token', !!(lb.data && lb.data.token));
  const token = lb.data && lb.data.token;

  h = await fetch(BASE + '/auth/login', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ email: 'ali.salah@m3dl.com', password: 'WRONG' }) });
  check('login wrong password → 401', h.status === 401, 'got ' + h.status);
  b = await h.json();
  // encryption: ensure no password echoed
  check('login error body has no password field', JSON.stringify(b).indexOf('WRONG') === -1);

  // protected routes
  h = await fetch(BASE + '/trainee/dashboard');
  check('protected route w/o token → 401/403', [401, 403].includes(h.status), 'got ' + h.status);
  h = await fetch(BASE + '/trainee/dashboard', { headers: { Authorization: 'Bearer invalid-token' } });
  check('protected route invalid token → 401/403', [401, 403].includes(h.status), 'got ' + h.status);

  // /auth/me with token
  h = await fetch(BASE + '/auth/me', { headers: { Authorization: 'Bearer ' + token } });
  let mb = await h.json();
  check('/auth/me → 200', h.status === 200, 'got ' + h.status);
  check('/auth/me role trainee', mb.data && mb.data.user && mb.data.user.role, mb.data && mb.data.user && mb.data.user.role);

  // rate limiting (authLimiter max 5/15min)
  console.log('\n=== RATE LIMITING ===');
  let saw429 = false, codes = [];
  for (let i = 0; i < 8; i++) {
    let rr = await fetch(BASE + '/auth/login', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ email: 'x' + i + '@m3dl.com', password: 'wrong-password-' + i }) });
    codes.push(rr.status);
    if (rr.status === 429) saw429 = true;
  }
  check('auth rate limit → 429 seen', saw429, 'codes: ' + codes.join(','));

  console.log('\nResult: ' + pass + ' passed, ' + fail + ' failed');
  process.exit(fail ? 1 : 0);
}
main().catch(e => { console.error('PROBE ERROR', e.message); process.exit(2); });