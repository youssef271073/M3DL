/**
 * Seed test users for E2E testing.
 * Creates the test accounts needed by the Playwright test suite.
 * Run this before executing tests.
 */
const http = require('http');

const API_URL = process.env.API_URL || 'http://localhost:5000';

const testUsers = [
  { name: 'Owner Test', email: 'owner.test@m3dl.com', password: '123456', role: 'owner', phone: '01000000001' },
  { name: 'Ahmed Samir', email: 'ahmed.samir@m3dl.com', password: '123456', role: 'coach', phone: '01000000002' },
  { name: 'Ali Salah', email: 'ali.salah@m3dl.com', password: '123456', role: 'trainee', phone: '01000000003' },
  { name: 'Super Owner', email: 'super@m3dl.com', password: '123456', role: 'super_owner', phone: '01000000004' },
];

function apiRequest(method, path, data) {
  return new Promise((resolve, reject) => {
    const body = JSON.stringify(data);
    const url = new URL(path, API_URL);
    const options = {
      hostname: url.hostname,
      port: url.port,
      path: url.pathname,
      method,
      headers: {
        'Content-Type': 'application/json',
        'Content-Length': Buffer.byteLength(body),
      },
      timeout: 10000,
    };
    const req = http.request(options, res => {
      let responseBody = '';
      res.on('data', chunk => responseBody += chunk);
      res.on('end', () => {
        try {
          resolve({ status: res.statusCode, body: JSON.parse(responseBody) });
        } catch {
          resolve({ status: res.statusCode, body: responseBody });
        }
      });
    });
    req.on('error', reject);
    req.on('timeout', () => { req.destroy(); reject(new Error('Request timeout')); });
    req.write(body);
    req.end();
  });
}

async function main() {
  console.log('=== Seeding Test Users ===\n');

  for (const user of testUsers) {
    // Try to login first
    const loginResult = await apiRequest('POST', '/api/auth/login', {
      email: user.email,
      password: user.password,
    });

    if (loginResult.status === 200) {
      console.log(`  ✅ ${user.email} (${user.role}) — already exists, logged in successfully`);
      continue;
    }

    // Register the user
    console.log(`  📝 Registering ${user.email} (${user.role})...`);
    const registerResult = await apiRequest('POST', '/api/auth/register', user);

    if (registerResult.status === 201 || registerResult.status === 200) {
      console.log(`  ✅ ${user.email} — registered successfully`);
    } else if (registerResult.status === 409 || (registerResult.body && registerResult.body.message && registerResult.body.message.includes('already'))) {
      console.log(`  ⚠️  ${user.email} — already registered`);
    } else {
      console.log(`  ❌ ${user.email} — registration failed: ${JSON.stringify(registerResult.body)}`);
    }
  }

  console.log('\n=== Seed Complete ===');
}

main().catch(err => {
  console.error('Seed failed:', err.message);
  process.exit(1);
});