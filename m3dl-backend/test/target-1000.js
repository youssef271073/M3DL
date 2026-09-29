/**
 * Target Test — 1,000 concurrent users (the production target for 10,000
 * registered users).
 *
 * Ramp:     0 → 1000 (3m) → sustain 1000 (15m) → 0 (3m)
 * Threshold:
 *   - p(95) latency < 2000ms  (acceptance: if p95 > 2s → investigate bottleneck)
 *   - < 5% error rate
 *
 * Same role-aware flow as load-500.js. This is the go/no-go gate for the
 * 10,000-user production target.
 *
 * Pre-requisite:   node test/setup-load-test.js
 * Run:             k6 run test/target-1000.js
 */
import http from 'k6/http';
import { check, sleep } from 'k6';

export const options = {
  stages: [
    { duration: '3m', target: 1000 },
    { duration: '15m', target: 1000 },
    { duration: '3m', target: 0 },
  ],
  thresholds: {
    http_req_duration: ['p(95)<2000', 'p(99)<6000'], // 95% under 2s (acceptance gate), 99% under 6s
    http_req_failed: ['rate<0.05'],    // <5% errors
  },
};

const FIXTURES = JSON.parse(open(__ENV.FIXTURES || 'load-test-fixtures.json'));
const BASE_URL = __ENV.BASE_URL || FIXTURES.baseUrl || 'http://localhost:5000';

const ROLE_ENDPOINTS = {
  owner: `${BASE_URL}/api/owner/dashboard`,
  coach: `${BASE_URL}/api/coach/dashboard`,
  trainee: `${BASE_URL}/api/auth/me`,
};

export default function () {
  const user = FIXTURES.users[__VU % FIXTURES.users.length];
  const headers = {
    Authorization: `Bearer ${user.token}`,
    'Content-Type': 'application/json',
  };

  const primary = http.get(ROLE_ENDPOINTS[user.role] || ROLE_ENDPOINTS.trainee, { headers });
  check(primary, {
    'primary endpoint 200': (r) => r.status === 200,
    'primary endpoint < 2000ms': (r) => r.timings.duration < 2000,
  });

  const notifications = http.get(`${BASE_URL}/api/notifications?limit=20`, { headers });
  check(notifications, {
    'notifications 200': (r) => r.status === 200,
  });

  sleep(1);
}