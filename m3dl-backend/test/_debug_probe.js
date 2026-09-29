// Non-committed debug probe — what status/body do repeat authed requests return?
const http = require('http');
const f = require('./load-test-fixtures.json');

function get(path, token) {
  return new Promise((resolve) => {
    const req = http.request({ host: 'localhost', port: 5000, path, method: 'GET', headers: { Authorization: `Bearer ${token}` } }, (res) => {
      let body = '';
      res.on('data', (c) => { body += c; });
      res.on('end', () => resolve({ status: res.statusCode, body: body.slice(0, 400), headers: res.headers }));
    });
    req.on('error', (e) => resolve({ status: 0, body: e.message }));
    req.end();
  });
}

(async () => {
  const owner = f.users.find((u) => u.role === 'owner');
  const trainee = f.users.find((u) => u.role === 'trainee');
  const coach = f.users.find((u) => u.role === 'coach');

  console.log('=== auto/me (trainee) x3 ===');
  for (let i = 1; i <= 3; i++) {
    const r = await get('/api/auth/me', trainee.token);
    console.log(`#${i} status=${r.status} rateLimitRemaining=${r.headers['ratelimit-remaining']} retryAfter=${r.headers['retry-after']}`,
      r.status === 200 ? '' : ` | body=${r.body}`);
  }

  console.log('=== notifications (trainee) x3 ===');
  for (let i = 1; i <= 3; i++) {
    const r = await get('/api/notifications?limit=20', trainee.token);
    console.log(`#${i} status=${r.status} rateLimitRemaining=${r.headers['ratelimit-remaining']}`);
    if (r.status !== 200) console.log(`  body=${r.body}`);
  }

  console.log('=== owner/dashboard x2 ===');
  for (let i = 1; i <= 2; i++) {
    const r = await get('/api/owner/dashboard', owner.token);
    console.log(`#${i} status=${r.status}`);
    if (r.status !== 200) console.log(`  body=${r.body}`);
  }

  process.exit(0);
})().catch((e) => { console.error('PROBE_FAIL', e); process.exit(1); });