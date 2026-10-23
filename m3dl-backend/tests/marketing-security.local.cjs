// Fixed loopback target, max 12 requests, no redirects/off-host traffic.
const assert = require('node:assert/strict');
const http = require('node:http');
const fs = require('node:fs');
const path = require('node:path');
async function main() {
  const base = 'http://127.0.0.1:4603'; const results = []; let requests = 0;
  const request = async route => { assert.ok(++requests <= 12); return fetch(base + route, { redirect: 'manual', signal: AbortSignal.timeout(5000) }); };
  const check = (name, passed) => results.push({ name, passed: Boolean(passed) });
  const home = await request('/'); const html = await home.text();
  check('Production-built marketing home loads', home.status === 200 && html.includes('معضل'));
  const headers = Object.fromEntries(['content-security-policy', 'x-frame-options', 'x-content-type-options', 'referrer-policy'].map(k => [k, home.headers.get(k)]));
  check('Security response headers present', Object.values(headers).every(Boolean));
  check('CSP blocks framing and object content', headers['content-security-policy']?.includes("frame-ancestors 'none'") && headers['content-security-policy']?.includes("object-src 'none'"));
  for (const route of ['/.env', '/.git/config', '/package.json', '/src/app/layout.tsx', '/api/auth/reset-password']) {
    const res = await request(route); await res.arrayBuffer(); check(`No sensitive file/API at ${route}`, res.status === 404);
  }
  const marker = '<img src=x onerror="window.__marketingProbe=true">';
  const injected = await request('/?q=' + encodeURIComponent(marker));
  check('Query marker is not reflected as executable HTML', !(await injected.text()).includes(marker));
  const redirect = await request('/?next=' + encodeURIComponent('https://attacker.invalid'));
  await redirect.arrayBuffer(); check('next parameter does not cause external redirect', !redirect.headers.get('location'));
  let collectorHits = 0;
  const collector = http.createServer((req,res) => { collectorHits++; res.end('local SSRF marker'); });
  await new Promise(resolve => collector.listen(0, '127.0.0.1', resolve));
  try {
    const url = `http://127.0.0.1:${collector.address().port}/marker`;
    const image = await request('/_next/image?url=' + encodeURIComponent(url) + '&w=640&q=75');
    await image.arrayBuffer();
    check('Image optimizer rejects unconfigured internal URL without fetching it', image.status === 400 && collectorHits === 0);
  } finally { collector.closeAllConnections(); await new Promise(resolve => collector.close(resolve)); }
  const report = { target: base, requests, results, observedLocalHeaders: headers,
    limitations: 'Static marketing build only. No live TLS/CDN settings, full RSC exploit assessment, or third-party infrastructure tested.' };
  fs.writeFileSync(path.join(__dirname, 'marketing-security-results.json'), JSON.stringify(report, null, 2) + '\n');
  console.log(JSON.stringify(report, null, 2));
  if (results.some(r => !r.passed)) process.exitCode = 1;
}
main().catch(err => { console.error(err.name, err.message); process.exitCode = 1; });
