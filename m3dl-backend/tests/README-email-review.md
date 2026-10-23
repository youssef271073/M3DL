# Local email/auth review

Run the isolated suite from the repository root:

```powershell
node --test m3dl-backend/tests/email-review.isolated.test.cjs
```

It executes the production services/controllers with blocked imports and mocked
Auth, HTTP and persistence. It does not load `.env` or start the application.

For real PostgreSQL concurrency checks, set `LOCAL_OTP_DATABASE_URL` privately to
a **loopback-only test database**, then run:

```powershell
node m3dl-backend/tests/otp-postgres.local.cjs
```

This test creates a uniquely named schema and only drops that schema in `finally`.
It uses two Prisma clients. It never loads Supabase or any user records.

## Runtime changes

- SMTP2GO success requires `succeeded: 1`, `failed: 0`, and no failure entries.
- Malformed responses, network failures, timeouts and ambiguous provider failures
  never trigger automatic fallback. Error bodies are never logged or returned.
- Resend requires a non-sandbox sender plus `RESEND_SENDER_VERIFIED=true`.
  Set that flag only after the sender domain is actually verified with Resend.
  `MAIL_PROVIDER=smtp2go` selects SMTP2GO only; `auto` enables eligible fallback.
- OTP challenges use the existing table. Its TEXT IDs have a purpose prefix;
  there are no schema changes. Old unscoped codes/tokens will require a fresh request.
- Reservation and activation use short transaction-level PostgreSQL advisory
  locks. Email delivery happens outside transactions. Pending/failed reservations
  have `verified=true` (unusable). The prior active challenge stays usable until
  replacement activation commits. Cooldown is 60 seconds, shared across instances
  for the same email/purpose, and persists on failures/crashes.
- OTP consumption and attempt increments use the same transaction lock. Reset
  capabilities are random, stored hashed in consumed reset challenge rows, and
  atomically deleted before calling Auth. If Auth fails, request a new code;
  consumed capabilities are never restored for replay.
- Self-registration does not issue a session before email verification. Coach
  approval does not confirm mailbox ownership; claiming an invitation now also
  requires a code sent to that mailbox. Coach admin reset only sends an email;
  the coach sets the password through the public recovery page.
- Registration/verification pages no longer persist passwords or autofill server
  OTP values. Recovery reads `data.resetToken` from the response envelope.

IP/email middleware counters remain process-local. Database cooldown and attempt
limits apply across instances; the middleware alone is not a global distributed
rate limiter. No claim of real SMTP2GO inbox delivery is made by these tests.

Deployment and environment changes require explicit approval. Do not run the
historical temporary integration/cleanup scripts: they mixed local data with
Production Auth. This suite does not verify unrelated legacy admin-created
trainee/owner provisioning workflows.
