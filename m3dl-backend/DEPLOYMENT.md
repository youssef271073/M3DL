# M3DL Backend — Production Deployment Guide

Scaling plan for the **10,000-user target** (~1,000–2,000 concurrent).

| Step | What | Status |
|------|------|--------|
| 1 | Load tests after fixes (JWT cache, notifications cache, pool 30→50) | `test/LOAD_TEST_AFTER_FIXES.md` |
| 2 | Redis in production (shared, persistent cache) | ✅ this doc + `test/redis-smoke.js` |
| 3 | Multiple servers (horizontal scaling) | ✅ this doc + `test/multi-instance-test.js` |

---

## 1. Architecture

```
                    ┌─ Server 1 (Node + Express + Socket.IO)
Load Balancer ──────┼─ Server 2 (Node + Express + Socket.IO)
 (Nginx / Cloudflare ┼─ Server 3 (Node + Express + Socket.IO)
  / AWS ALB)         │
                     └── Redis (shared cache + Socket.IO adapter)
                              │  (Upstash Redis or managed/self-hosted)
                         PostgreSQL (Supabase or managed, via pooler)
```

- Every request is **stateless**: Supabase JWTs are verified locally by a
  300s in-memory cache (`src/auth/auth.service.js`), so any instance can
  serve any user — no session stickiness is required for REST.
- Socket.IO scaling uses a **shared Redis pub/sub adapter** (`src/socket.js`,
  enabled with `SOCKET_REDIS_URL`) so rooms and broadcasts (`io.to(...)`,
  typing, new-message, `notification:new`) cross every instance.
- The cache layer (`src/services/cache.service.js`) has two drivers:
  `memory` (dev) and `redis` (prod). Redis is **shared and survives restarts**;
  memory is per-process and lost on restart.

---

## 2. Redis in production (Step 2)

### 2.1 Why Redis

| | In-memory (dev) | Redis (prod) |
|---|---|---|
| Shared across instances | ❌ one value per process (stale/rebuilt per server) | ✅ single source of truth |
| Survives restart | ❌ cold cache after every deploy | ✅ warm after restart |
| Cache size | bounded by process RSS (~350 MB at 500 VU) | external, shared |
| Hit-rate parity | identical keys/TTLs (both drivers used in load tests) | identical |
| Failure mode | process-local | `CACHE_DRIVER=redis` falls back to memory |

### 2.2 Upstash setup

1. Sign up at https://upstash.com → **Create database** (region near your
   servers; enable TLS).
2. From the console copy:
   - **REST URL** (`https://<name>-<id>.upstash.io`) and **REST Token** —
     used by the CacheService REST driver.
   - **Redis URL over TCP** (`rediss://default:<token>@<host>:337`) — used by
     ioredis for the Socket.IO pub/sub adapter (see 2.4 for why two clients).
3. Configure `.env` (see `.env.example`):

```bash
# Cache
CACHE_DRIVER=redis          # memory (default) for development
UPSTASH_REDIS_REST_URL=https://your-db.upstash.io
UPSTASH_REDIS_REST_TOKEN=your_redis_rest_token

# Socket.IO shared adapter (multi-instance only)
SOCKET_REDIS_URL=rediss://default:your_redis_rest_token@your-db.upstash.io:337
```

### 2.3 Fallback if Redis fails

- **CacheService**: when `CACHE_DRIVER=redis` is set but the REST client
  cannot connect (or env is missing), the service logs a warning and switches
  to the in-memory driver. Requests fall back to PostgreSQL — the API never
  crashes or 500s because of cache (`cache.service.js`).
- **Socket adapter**: when `SOCKET_REDIS_URL` is missing/unreachable, the
  server keeps the default in-memory adapter and boots normally
  (`socket.js` — `installSocketRedisAdapter`). Multi-instance broadcasts only
  work while Redis is up; `error` handlers log connection problems.
- **Health**: `GET /api/health` reports `checks.cache` and (when configured)
  `checks.redis`; `GET /api/metrics` shows `cache.effectiveDriver`,
  hit/miss counters and pool gauges.

### 2.4 Why two Redis clients (REST + wire protocol)

- `@upstash/redis` (REST) drives `CacheService` for **command/response**
  (`GET/SET/DEL/KEYS`) — perfect for caching.
- The Socket.IO adapter needs **pub/sub** (`SUBSCRIBE`/`PSUBSCRIBE` +
  `message`/`pmessage`). The Upstash REST API cannot subscribe, so
  `src/socket.js` uses `ioredis` against the same Upstash database over the
  Redis **wire protocol** (`rediss://…`). A self-hosted Redis or Memurai
  (`redis://localhost:6379`) works identically for local development.

### 2.5 Verify

```bash
# Round-trip through the CacheService redis driver
CACHE_DRIVER=redis node test/redis-smoke.js roundtrip m3dl:smoke:value

# Persistence: write, then read with a FRESH client (= after a server restart)
CACHE_DRIVER=redis node test/redis-smoke.js persist m3dl:smoke:persisted hello
node test/redis-smoke.js verify m3dl:smoke:persisted

# Socket.IO pub/sub endpoint reachability
node test/redis-smoke.js socket "$SOCKET_REDIS_URL"
```

Expected: `ALL CHECKS PASSED`. Compare cache stats before/after via
`GET /api/metrics` (see `test/LOAD_TEST_AFTER_FIXES.md`, "Redis comparison").
---

## 3. Multiple servers (horizontal scaling) — Step 3

### 3.1 Socket.IO: shared adapter (implemented)

`src/socket.js` calls `installSocketRedisAdapter(io)` on boot:

- If `SOCKET_REDIS_URL` is set **and** connects within 3–5 s, `io.adapter`
  is replaced with `createAdapter(pubClient, subClient)` from
  `@socket.io/redis-adapter` (ioredis clients).
- Otherwise it keeps the in-memory adapter (single-instance mode) and logs a
  warning. `SOCKET_REDIS_URL` defaults to unset → **no behavior change** for
  current single-server deployments.

Dependencies added: `@socket.io/redis-adapter`, `ioredis` (dev:
`socket.io-client` for the test harness).

### 3.2 Session affinity

No sticky sessions are needed for REST (stateless JWT verification with the
cached Supabase check). Socket.IO does benefit from sticky sessions
(cookie/IP hash) so a reconnecting socket lands on its previous instance,
but with the Redis adapter the shared room registry serves it correctly
either way.

Nginx example (least-conn + WebSocket upgrade + health check):

```nginx
upstream m3dl {
    least_conn;
    server 10.0.0.11:5000;
    server 10.0.0.12:5000;
    server 10.0.0.13:5000;
}
server {
    listen 443 ssl;
    location / {
        proxy_pass http://m3dl;
        proxy_http_version 1.1;
        proxy_set_header Upgrade $http_upgrade;          # WebSocket
        proxy_set_header Connection "upgrade";
        proxy_set_header X-Forwarded-For $proxy_add_x_forwarded_for;
    }
    location = /api/health { proxy_pass http://m3dl; }   # LB health probe
}
```

Health checks: `GET /api/health` returns **200** with
`checks.database=ok` and `checks.cache=ok` (503 when degraded). Point the
load balancer at `/api/health`; unhealthy instances are ejected automatically.

### 3.3 Database connection pooling

- Each backend keeps a Prisma pool (`DATABASE_CONNECTION_LIMIT`, default 50).
- **Do not** run `3 servers × 50 = 150` direct connections against managed
  Postgres (Supabase `max_connections` is often 100). Use the **Supabase
  connection pooler** (PgBouncer, port **6543**): every instance connects to
  `postgresql://…@aws-0-….pooler.supabase.com:6543/postgres`; Prisma's
  `connection_limit` then bounds *logical* clients and PgBouncer multiplexes
  them onto a small physical pool. Self-hosted PG: raise `max_connections`
  (≥ 100) or run PgBouncer on similar terms.
- Verify readiness: `GET /api/health → checks.pool.status` (degraded while
  queries queue) and `GET /api/metrics → database.pool.waitingApprox`
  (waiting > 0 means the pool is the bottleneck).

### 3.4 Local multi-instance verification (no Redis install needed)

`scripts/redis-mock-server.js` is a **test-double** RESP pub/sub server
(127.0.0.1:6379) so the wiring can be validated end-to-end on a machine
without Redis/Docker:

```bash
node test/setup-load-test.js          # fresh fixtures (tokens expire in 1h)
node test/multi-instance-test.js
```

The harness starts two backend instances (5050/5051) with the shared
adapter, proves a **message emitted on instance A reaches a socket on
instance B**, then verifies **graceful degradation** (an instance with an
unreachable `SOCKET_REDIS_URL` still boots healthy). Exit 0 = PASS.

---

## 4. Production checklist

- [ ] `CACHE_DRIVER=redis` + Upstash creds (or managed Redis)
- [ ] `SOCKET_REDIS_URL=rediss://…` set on every instance
- [ ] DB via pooler: `DATABASE_URL=postgresql://…@….pooler.supabase.com:6543/…`
- [ ] `DATABASE_CONNECTION_LIMIT=50`, `DATABASE_POOL_TIMEOUT=10`
- [ ] Load balancer health-checks `GET /api/health` (200 = healthy)
- [ ] WebSocket `Upgrade` headers + (optional) sticky sessions for Socket.IO
- [ ] `RATE_LIMIT_API_MAX` unset (default 100 req/IP/15min) outside load tests
- [ ] `NODE_ENV=production`, `CLIENT_URL` set, Sentry / `SLACK_WEBHOOK_URL` configured
- [ ] `node --check` passes on every instance (see §5)

---

## 5. Final verification (runbook)

```bash
cd m3dl-backend
node --check src/**/*.js                    # all files parse
node scripts/redis-mock-server.js 6379 &     # only for local multi-instance
node test/setup-load-test.js                 # fresh Supabase JWTs (1h window)
node test/redis-smoke.js socket redis://127.0.0.1:6379
node test/multi-instance-test.js
k6 run test/smoke.js                         # or target-1000.js for the gate
curl -s localhost:5000/api/health            # 200 healthy
curl -s localhost:5000/api/metrics -H "Authorization: Bearer $TOKEN"  # cache + pool
```