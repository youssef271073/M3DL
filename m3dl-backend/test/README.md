# M3DL Load-Testing Suite (k6)

Scripts for validating the M3DL backend under load.

## Prerequisites

- **k6** — download from https://k6.io (or `brew install k6` / `apt-get install k6`).
  A local copy used for these runs sits in `../../tools/k6/`.
- Backend running: `cd ../ && npm start` (default `http://localhost:5000`).
- **Fresh test data + tokens** (Supabase JWTs expire after 1 hour):

```bash
node test/setup-load-test.js
```

This creates 50 auth users (30 owners, 10 coaches, 10 trainees), 1 super_owner,
and a gym with 200 trainees, then writes `test/load-test-fixtures.json`
containing `users: [{ index, userId, role, token }]`.

Configure `.env`:
- `LOAD_TEST_BASE_URL` — base URL (default `http://localhost:5000`).
- `RATE_LIMIT_API_MAX=1000000` — the default per-IP API limiter is
  100 req/15min; a single-machine k6 generator must raise this for the session
  (leave it unset in production).

## Running

```bash
k6 run test/smoke.js
k6 run test/load-500.js
k6 run test/stress-1500.js        # NEW — intermediate stress point
k6 run test/stress-2500.js
k6 run test/target-1000.js        # NEW — 10,000-user acceptance gate
k6 run test/spike-5000.js
```

Environment overrides:
- `BASE_URL` — target server (`k6 run -e BASE_URL=http://... test/load-500.js`).
- `FIXTURES` — alternate fixtures path.

## What each script does

| Script | Description |
|--------|-------------|
| `smoke.js` | 10 VUs × 30 s, `GET /api/health` — canary. |
| `load-500.js` | Ramp to 500 VUs: role dashboard + notifications + 1 s think time. |
| `stress-1500.js` | Ramp to 1,500 VUs (thresholds `p95<1000ms, p99<3000ms`, `<5%`). |
| `stress-2500.js` | Ramp to 2,500 VUs, thresholds `p95<1000ms`, `<5%` errors. |
| `target-1000.js` | Sustained 1,000 VUs for 15 min — the **10,000-user gate** (thresholds `p95<2000ms`, p99<6000ms). |
| `spike-5000.js` | Instant burst to 5,000 VUs for 2 minutes. |

`setup-load-test.js` is idempotent: re-running cleans up `*@m3dl.example`
accounts (Prisma + Supabase) before recreating.

## Production-readiness companion scripts (Steps 2 & 3)

| Script | What it verifies |
|--------|------------------|
| `test/redis-smoke.js` | Redis driver round-trip + persistence across a fresh client (server restart) + `SOCKET_REDIS_URL` PING. Requires Upstash creds (`CACHE_DRIVER=redis`). |
| `test/multi-instance-test.js` | Boots `scripts/redis-mock-server.js` + 2 backend instances → proves cross-instance Socket.IO broadcast via the Redis adapter, then graceful in-memory fallback when Redis is unreachable. |
| `scripts/redis-mock-server.js` | Minimal RESP (Redis wire-protocol) pub/sub test double — lets the adapter wiring be verified locally without installing Redis (NOT for production). |
| `test/LOAD_TEST_AFTER_FIXES.md` | Full before/after campaign incl. bottleneck analysis + Redis + scaling notes. |

## Companion scripts

- `capture-metrics.ps1` — samples `/api/metrics` (super_owner token) every 20s
  during a run into `test/k6-output/server-metrics.log` (cache + pool + RSS).
- `watch-k6.ps1` — appends a completion marker to `test/k6-output/k6-status.log`
  when k6 exits (useful for orchestrating long runs in CI).

## Interpreting results

See `LOAD_TEST_RESULTS.md` (pre-fix) and `LOAD_TEST_AFTER_FIXES.md`
(post-fix, recommended). Key post-fix numbers (k6 v2.2.0, local machine):
legend: caches = JWT + notifications cache; final = + pool 50 + TTL jitter.

| Test | Req/s | P95 | Errors |
|------|-------|-----|--------|
| Smoke (after) | ~195 | 73 ms | 0% |
| Load-500 (after) | ~127 | 3.66 s | 0% (see bottleneck note in the doc) |
| Stress-1500 (pre-jitter) | ~134 | 17.3 s | 16.3% (thundering herd — fixed by jitter) |
| Stress-2500 (after) | ~238 | 16.8 s | 36.8% (single-instance ceiling → see DEPLOYMENT.md §3) |
| Target-1000 (tuned) | ~240 | 5.49 s | ≤0.67% (all HTTP 401 token-expiry artifact) |