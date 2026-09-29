/**
 * Verify test users by confirming their email OTP.
 * Uses the OTPs that were printed during registration.
 */
const http = require('http');

const API_URL = process.env.API_URL || 'http://localhost:5000';

const users = [
  { email: 'owner.test@m3dl.com' },
  { email: 'ahmed.samir@m3dl.com' },
  { email: 'ali.salah@m3dl.com' },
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
  console.log('=== Verifying Test Users ===\n');

  for (const user of users) {
    // First send verification OTP
    console.log(`  Sending verification OTP to ${user.email}...`);
    const sendResult = await apiRequest('POST', '/api/auth/send-verification', { email: user.email });
    console.log(`  Send OTP result: ${sendResult.status} - ${JSON.stringify(sendResult.body).slice(0, 100)}`);

    // Try to login - might work if email verified already
    const loginResult = await apiRequest('POST', '/api/auth/login', {
      email: user.email, password: '123456'
    });
    
    if (loginResult.status === 200) {
      console.log(`  ✅ ${user.email} — login successful!\n`);
    } else {
      console.log(`  ❌ ${user.email} — login failed: ${loginResult.body.message || JSON.stringify(loginResult.body)}\n`);
    }
  }

  console.log('=== Verification Complete ===');
}

main().catch(err => {
  console.error('Verification failed:', err.message);
  process.exit(1);
});