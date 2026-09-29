/**
 * Stress Test — 1,500 concurrent users.
 *
 * Ramp:     0 → 1000 (4m) → 1500 (10m) → 0 (4m)
 * Threshold:
 *   - p(95) latency < 1000ms
 *   - < 5% error rate
 *
 * Same role-aware flow as load-500.js / stress-2500.js — the intermediate
 * stress point between the healthy 500-VU load test and the 2,500-VU breaking
 * point. Used by the "after fixes" campaign to find where the current build
 * starts to degrade.
 *
 * Pre-requisite:   node test/setup-load-test.js
 * Run:             k6 run test/stress-1500.js
 */
import http from 'k6/http';
import { check, sleep } from 'k6';

export const options = {
  stages: [
    { duration: '4m', target: 1000 },
    { duration: '10m', target: 1500 },
    { duration: '4m', target: 0 },
  ],
  thresholds: {
    http_req_duration: ['p(95)<1000', 'p(99)<3000'], // 95% under 1s, 99% under 3s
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
    'primary endpoint < 1000ms': (r) => r.timings.duration < 1000,
  });

  const notifications = http.get(`${BASE_URL}/api/notifications?limit=20`, { headers });
  check(notifications, {
    'notifications 200': (r) => r.status === 200,
  });

  sleep(1);
}