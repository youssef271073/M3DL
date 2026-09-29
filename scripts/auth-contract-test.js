// Live auth contract test: verifies /api/health and /api/auth/login work with the new bridge
const path = require('path');
const backendDir = path.join(__dirname, '..', 'm3dl-backend');
require(path.join(backendDir, 'node_modules', 'dotenv')).config({ path: path.join(backendDir, '.env') });

process.env.PORT = '5996';
const server = require(path.join(backendDir, 'src', 'server'));
const BASE = 'http://localhost:5996/api';

async function main() {
  // Wait for server to be ready
  await new Promise(r => setTimeout(r, 1500));

  // 1. Health check
  const health = await fetch(BASE + '/health');
  const healthBody = await health.json();
  console.log('HEALTH:', health.status, healthBody.success ? 'OK' : 'FAIL');

  // 2. Login with test trainee credentials (tests/config.js accounts)
  const loginRes = await fetch(BASE + '/auth/login', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ email: 'ali.salah@m3dl.com', password: '123456' }),
  });
  const loginBody = await loginRes.json();
  console.log('LOGIN STATUS:', loginRes.status);
  console.log('LOGIN success:', loginBody.success);
  console.log('LOGIN message:', loginBody.message);
  console.log('LOGIN has token:', !!(loginBody.data && loginBody.data.token));
  console.log('LOGIN has user:', !!(loginBody.data && loginBody.data.user));

  // 3. Test invalid credentials
  const badLogin = await fetch(BASE + '/auth/login', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ email: 'ali.salah@m3dl.com', password: 'wrongpass' }),
  });
  const badBody = await badLogin.json();
  console.log('BAD LOGIN STATUS:', badLogin.status, '(expected 401)');
  console.log('BAD LOGIN success:', badBody.success, '(expected false)');

  // 4. Test /auth/me with the token from login
  const token = loginBody.data.token;
  const meRes = await fetch(BASE + '/auth/me', {
    headers: { Authorization: 'Bearer ' + token },
  });
  const meBody = await meRes.json();
  console.log('ME STATUS:', meRes.status, '(expected 200)');
  console.log('ME success:', meBody.success, '(expected true)');
  console.log('ME user role:', meBody.data && meBody.data.user && meBody.data.user.role, '(expected trainee)');

  // 5. Test /auth/register with a unique email
  const uniqueEmail = 'contract_test_' + Date.now() + '@m3dl.com';
  const regRes = await fetch(BASE + '/auth/register', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ name: 'Contract Test', email: uniqueEmail, password: '123456', role: 'trainee' }),
  });
  const regBody = await regRes.json();
  console.log('REGISTER STATUS:', regRes.status, '(expected 201)');
  console.log('REGISTER success:', regBody.success, '(expected true)');
  console.log('REGISTER has token:', !!(regBody.data && regBody.data.token), '(expected true)');

  process.exit(0);
}

main().catch(err => {
  console.error('TEST ERROR:', err.message);
  process.exit(1);
});