/** Handoff ticket flow test (no browser): mint -> redeem -> reuse/tamper/role. */
const http = require('http');
const path = require('path');
const fs = require('fs');

const envText = fs.readFileSync(path.join(__dirname, '../m3dl-backend/.env'), 'utf8');
envText.split(/\r?\n/).forEach((line) => {
  const m = line.match(/^\s*([A-Z0-9_]+)\s*=\s*(.*)\s*$/);
  if (m && process.env[m[1]] === undefined) process.env[m[1]] = m[2].replace(/^["']|["']$/g, '');
});
process.env.CONTROL_HANDOFF_SECRET = 'handoff-test-secret-0123456789';
process.env.CONTROL_SESSION_SECRET = process.env.CONTROL_SESSION_SECRET || 'local-control-secret-0123456789abcdef';

const prisma = require('../m3dl-backend/src/config/prisma');
const authService = require('../m3dl-backend/src/auth/auth.service');
const redeem = require('./lib/handlers/auth-handoff');

let failures = 0;
const check = (n, c, i) => { console.log(`${c ? 'PASS' : 'FAIL'} - ${n}${i ? ' | ' + i : ''}`); if (!c) failures++; };

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
/** asyncHandler-based controllers run in the background and report errors via next(). */
async function invoke(fn, req, res) {
  let nextErr = null;
  fn(req, res, (e) => { nextErr = e; });
  await sleep(600);
  if (nextErr) throw nextErr;
  return res;
}

function fakeRes() {
  return {
    statusCode: 200,
    headers: {},
    body: null,
    _json: null,
    status(code) { this.statusCode = code; return this; },
    json(obj) { this._json = obj; this.body = JSON.stringify(obj); return this; },
    setHeader(k, v) { this.headers[k] = v; },
    getHeader(k) { return this.headers[k]; },
    end(b) { if (b !== undefined) this.body = b; },
  };
}

(async () => {
  const rnd = Math.random().toString(36).slice(2, 8);
  const SUPER = `ho-super-${rnd}@example.com`;
  const TRAINEE = `ho-trainee-${rnd}@example.com`;
  const PW = 'Test1234!';
  const created = [];
  try {
    const s = await authService.adminCreateUser(SUPER, PW, { name: 'HO Super', role: 'super_owner' }, true);
    const su = await prisma.user.create({ data: { supabaseId: s.id, name: 'HO Super', email: SUPER, password: 'supabase-managed', role: 'super_owner', isEmailVerified: true } });
    created.push(su.id);
    const t = await authService.adminCreateUser(TRAINEE, PW, { name: 'HO Trainee', role: 'trainee' }, true);
    const tu = await prisma.user.create({ data: { supabaseId: t.id, name: 'HO Trainee', email: TRAINEE, password: 'supabase-managed', role: 'trainee', isEmailVerified: true } });
    created.push(tu.id);

    // --- mint via the CORE controller (as if the super owner clicked the button) ---
    const mintRes = fakeRes();
    await invoke(
      require('../m3dl-backend/src/controllers/control-handoff.controller').createControlHandoff,
      { user: { id: su.id, email: SUPER } },
      mintRes
    );
    const mintBody = JSON.parse(mintRes.body);
    const url = mintBody.data.url;
    check('mint returns control url', mintBody.success && url.includes('/api/auth-handoff?ticket='), url.slice(0, 60));

    const ticket = decodeURIComponent((url.match(/ticket=([^&]+)/) || [])[1] || '');

    // --- redeem (valid) ---
    const r1 = fakeRes();
    await redeem({ method: 'GET', url: '/api/auth-handoff?ticket=' + encodeURIComponent(ticket), headers: { 'user-agent': 'test' } }, r1);
    check('valid ticket ->302 + session cookie', r1.statusCode === 302 && r1.headers.Location === '/dashboard.html' && String(r1.headers['Set-Cookie'] || '').includes('ctrl_session='),
      `status=${r1.statusCode} loc=${r1.headers.Location}`);

    // --- reuse (single-use) ---
    const r2 = fakeRes();
    await redeem({ method: 'GET', url: '/api/auth-handoff?ticket=' + encodeURIComponent(ticket), headers: {} }, r2);
    check('reuse -> err=expired (single-use)', r2.statusCode === 302 && String(r2.headers.Location).includes('err=expired'), r2.headers.Location);

    // --- tampered ---
    const bad = ticket.slice(0, -2) + (ticket.slice(-2) === 'aa' ? 'bb' : 'aa');
    const r3 = fakeRes();
    await redeem({ method: 'GET', url: '/api/auth-handoff?ticket=' + encodeURIComponent(bad), headers: {} }, r3);
    check('tampered -> err=handoff', r3.statusCode === 302 && String(r3.headers.Location).includes('err=handoff'), r3.headers.Location);

    // --- role defense: mint for a TRAINEE ---
    const mint2 = fakeRes();
    await invoke(
      require('../m3dl-backend/src/controllers/control-handoff.controller').createControlHandoff,
      { user: { id: tu.id, email: TRAINEE } },
      mint2
    );
    const ticket2 = decodeURIComponent((JSON.parse(mint2.body).data.url.match(/ticket=([^&]+)/) || [])[1] || '');
    const r4 = fakeRes();
    await redeem({ method: 'GET', url: '/api/auth-handoff?ticket=' + encodeURIComponent(ticket2), headers: {} }, r4);
    check('non-super owner -> err=role (DB re-check)', r4.statusCode === 302 && String(r4.headers.Location).includes('err=role'), r4.headers.Location);
  } catch (e) {
    console.log('ERROR', e && e.message);
    failures++;
  } finally {
    // cleanup: nonce rows + users
    await prisma.appSettings.deleteMany({ where: { key: { startsWith: 'control:nonce:' } } });
    await prisma.appSettings.deleteMany({ where: { key: { startsWith: 'audit:' }, value: { contains: 'ho-' } } });
    await prisma.user.deleteMany({ where: { email: { in: [] } } }).catch(() => {});
    const users = await prisma.user.findMany({ where: { email: { contains: 'ho-' } }, select: { id: true } });
    await prisma.user.deleteMany({ where: { id: { in: users.map((u) => u.id) } } });
    await prisma.$disconnect();
    console.log('cleanup done');
    console.log(failures === 0 ? '\nALL PASS' : `\n${failures} FAILED`);
    process.exit(failures === 0 ? 0 : 1);
  }
})();
