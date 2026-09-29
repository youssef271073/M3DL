#!/usr/bin/env node
/**
 * Fix #10 verification — upload MIME + size validation against a live instance.
 * Usage: node scripts/test-upload.js
 */
const { spawn } = require('child_process');
const path = require('path');

const backendDir = path.join(__dirname, '..', 'm3dl-backend');
const PORT = process.env.TEST_UPLOAD_PORT || 6022;
const BASE = `http://127.0.0.1:${PORT}`;

let pass = 0, fail = 0;
function record(name, ok, detail = '') {
  if (ok) pass++; else fail++;
  console.log(`${ok ? '  PASS' : '  FAIL'}  ${name}${detail ? '  — ' + detail : ''}`);
}

async function waitHealthy(t = 40000) {
  const d = Date.now() + t;
  while (Date.now() < d) {
    try { const r = await fetch(`${BASE}/api/health`); if (r.status === 200) return true; } catch { /* wait */ }
    await new Promise((r) => setTimeout(r, 500));
  }
  return false;
}

async function uploadAvatar(token, { filename, mimeType, buffer }) {
  const form = new FormData();
  form.append('avatar', new Blob([buffer], { type: mimeType }), filename);
  const res = await fetch(`${BASE}/api/upload/avatar`, {
    method: 'POST',
    headers: { Authorization: `Bearer ${token}` },
    body: form,
  });
  let json = null;
  try { json = await res.json(); } catch { /* non-json */ }
  return { status: res.status, body: json };
}

async function main() {
  const server = spawn(process.execPath, [path.join(backendDir, 'src', 'server.js')], {
    env: { ...process.env, PORT: String(PORT), NODE_ENV: 'test', LOG_LEVEL: 'error' },
    cwd: backendDir, stdio: 'ignore',
  });
  try {
    if (!(await waitHealthy())) { console.error('server not healthy'); process.exit(1); }
    const login = await fetch(`${BASE}/api/auth/login`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ email: 'ali.salah@m3dl.com', password: '123456' }) });
    const lj = await login.json();
    const token = lj.data?.token;

    console.log('\n== Fix #10: upload validation ==');
    if (!token) { record('login token', false, 'could not login'); server.kill(); process.exit(1); }

    // .exe mimetype → 400 INVALID_FILE_TYPE
    let r = await uploadAvatar(token, { filename: 'evil.exe', mimeType: 'application/x-msdownload', buffer: Buffer.from('MZfake') });
    record('Upload .exe rejected (400)', r.status === 400, `got ${r.status} msg=${r.body?.message || ''}`);

    // .txt mimetype (not allowed) → 400
    r = await uploadAvatar(token, { filename: 'a.txt', mimeType: 'text/plain', buffer: Buffer.from('hello') });
    record('Upload .txt rejected (400)', r.status === 400, `got ${r.status} msg=${r.body?.message || ''}`);

    // 15MB image → 413 (too large)
    const big = Buffer.alloc(15 * 1024 * 1024, 7);
    r = await uploadAvatar(token, { filename: 'big.png', mimeType: 'image/png', buffer: big });
    record('Upload 15MB image rejected (413 too large)', r.status === 413, `got ${r.status} msg=${r.body?.message || ''}`);

    // Valid PNG (small) → 200 (allowed)
    r = await uploadAvatar(token, { filename: 'ok.png', mimeType: 'image/png', buffer: Buffer.from([0x89, 0x50, 0x4e, 0x47]) });
    record('Upload valid small PNG accepted', r.status === 200, `got ${r.status}`);

    server.kill();
    console.log(`\n==== Result: ${pass} passed, ${fail} failed ====`);
    process.exit(fail === 0 ? 0 : 1);
  } catch (e) {
    console.error('Error:', e.message);
    server.kill();
    process.exit(1);
  }
}

main();