/**
 * Spike Test — sudden burst of 5,000 users.
 *
 * Ramp:     0 → 5000 in 30s, hold 5,000 for 2 minutes, drop to 0 in 30s.
 * Goal:     find whether the pool/queue/cache survive a cold-start stampede
 *           (e.g. a live event, a marketing push, or a fan-out broadcast).
 *
 * Pre-requisite:   node test/setup-load-test.js
 * Run:             k6 run test/spike-5000.js
 */
import http from 'k6/http';
import { check, sleep } from 'k6';

export const options = {
  stages: [
    { duration: '30s', target: 5000 },
    { duration: '2m', target: 5000 },
    { duration: '30s', target: 0 },
  ],
  thresholds: {
    http_req_duration: ['p(95)<1500'], // spike budget is looser than steady-state
    http_req_failed: ['rate<0.10'],    // absorb up to 10% during the burst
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
    'primary endpoint 200 (spike)': (r) => r.status === 200,
    'primary endpoint < 1500ms (spike)': (r) => r.timings.duration < 1500,
  });

  const notifications = http.get(`${BASE_URL}/api/notifications?limit=20`, { headers });
  check(notifications, {
    'notifications 200 (spike)': (r) => r.status === 200,
  });

  sleep(1);
}
