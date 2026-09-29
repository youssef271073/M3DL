/**
 * Smoke Test — validates the system is up and responding within budget.
 *
 * 10 virtual users for 30 seconds hitting the public health endpoint.
 * The health endpoint is deliberately dependency-light (DB + cache checks)
 * so it acts as a quick canary before the heavier load tests.
 *
 * Run:  k6 run test/smoke.js
 */
import http from 'k6/http';
import { check } from 'k6';

export const options = {
  vus: 10,
  duration: '30s',
  thresholds: {
    http_req_duration: ['p(95)<200'],
    http_req_failed: ['rate<0.01'],
  },
};

const BASE_URL = __ENV.BASE_URL || 'http://localhost:5000';

export default function () {
  const res = http.get(`${BASE_URL}/api/health`);
  check(res, {
    'status is 200': (r) => r.status === 200,
    'response time < 200ms': (r) => r.timings.duration < 200,
    'health payload reports ok': (r) => {
      try {
        return r.json().data?.checks?.database === 'ok' || r.json().status === 'ok';
      } catch {
        return false;
      }
    },
  });
}