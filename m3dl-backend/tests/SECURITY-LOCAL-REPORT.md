# معضل — isolated security assessment, 2026-10-23

**Remediation update:** the findings below describe the initial assessment.
Local fixes and passing retests are documented in [SECURITY-REMEDIATION.md](SECURITY-REMEDIATION.md).

## Scope and isolation

- Current local working tree, based on commit `54d0e06`; findings are not a claim
  that the same revision is deployed.
- Real Express middleware, controller implementations and selected route
  declarations, running on randomly allocated loopback ports. Fake identities,
  mocked Prisma/Auth/email, actual OTP implementation. No real user changes.
- Node VM loading is dependency substitution for known project modules, not an OS
  sandbox for arbitrary hostile code. Imports are allowlisted; application
  bootstrap, `.env`, database clients and Supabase clients are never loaded.
- Marketing site freshly built from source and run via `next start` on loopback
  port 4603 with a minimal child environment and telemetry disabled. Build-time
  font fetching may contact public Google font services; no production API was
  targeted. Public advisory pages were read for dependency verification.
- Browser XSS proof uses the unchanged dashboard-binding script, a minimal DOM,
  synthetic API data and a dummy localStorage token on loopback port 4602.
  CSP blocks all outbound connections. No secrets or real tokens were read.
- Request helpers have fixed local targets, 3–5 second timeouts and request
  budgets. Pressure test: 12 sequential requests with configured cap 5, not DDoS.
- Existing security runner/probe were inspected but not executed: they start the
  normal backend or use existing accounts and do not isolate Production Auth.

## Test results

| Check | Result |
| --- | --- |
| `security-local.test.cjs` | 13 tests: 6 passed, 7 failed security expectations |
| `marketing-security.local.cjs` | 9/9 bounded HTTP checks passed |
| Browser dashboard XSS marker | Executed; could read dummy token |
| Browser marketing query marker | Did not execute; no injected image element |
| Source/lock inventory | 419 files scanned; JSON evidence saved |
| Marketing production build | Passed; 15 prerendered pages generated |

The 7 failing expectations are confirmed implementation findings, not harness
crashes. The Express rate-limit warning about a forged X-Forwarded-For with
trust-proxy disabled was expected during the local spoofing check; that general
limiter still returned 429. Cross-VM Promise warnings do not change assertions.

## Findings, prioritized

### S01 — Critical: cross-gym profile mutation enables recovery-account takeover

**Evidence:** `/coach/profile/:coachId` PUT checks approved owner role but not gym
ownership. `updateCoachProfile` changes `User.email` directly. Recovery looks up
that application email and subsequently changes the password for the stored
`supabaseId` without requiring that the address is the verified Auth mailbox.

The isolated HTTP sequence used owner A and coach B in gym B, changed the coach's
application email to a new controlled fixture address, requested recovery,
verified the actual generated OTP delivered to the mocked mailbox, then reached
`adminUpdateUser('auth-coach-b', { password: ... })`. The fake Auth sink recorded
the victim identity/password-change operation. No live password was changed.

References:
- `src/routes/index.js:390-394`
- `src/controllers/coach-profile.controller.js:195-226`
- `src/routes/index.js` forgot-password / verify-otp / reset-password handlers

**Fix:** enforce gym ownership, separate sensitive contact changes from profile
editing, require verified email-change workflow, and bind recovery to canonical
verified Auth ownership. Merely fixing OTP replay does not fix contact takeover.

### S02 — High: unsafe leaderboard HTML allows script execution and token access

`www/js/dashboard-bindings.js:220-233` and `256-269` interpolate displayName/name
directly into `innerHTML`. The leaderboard service returns a visible user's name
unchanged (`src/services/leaderboard.service.js:330-340`).

A harmless event-handler marker executed in a real browser through the actual
rendering code. It set booleans demonstrating access to a dummy localStorage
token. No exfiltration, real token theft or live session replay was performed.
This proves the rendering sink; end-to-end persistence was traced in source,
not exercised against a real account. Production CSP was not fetched.

**Fix:** render names as text, safely build DOM for dynamic values, review other
HTML interpolation sinks, and add an appropriate CSP. localStorage tokens amplify
the impact of XSS; assess token-storage architecture separately.

### S03 — High: authenticated users can read private coach information

An unrelated trainee received the fixture coach's salary through the real GET
profile handler. The same response includes email, phone, activity timestamps and
assignment/trainee metadata. Owner-only UI hiding is not server authorization.

Reference: `src/controllers/coach-profile.controller.js:11-45,129-190`.

**Fix:** separate public profile DTOs from owner/self private data and enforce
relationship/gym checks before accessing sensitive fields.

### S04 — High/Medium: privileged field writable through general profile endpoint

`website-visibility` has a super-owner-only route, but the general owner profile
update accepts `websiteVisible`. An owner fixture received 200 through that route.

References: `src/routes/index.js:391-393`,
`src/controllers/coach-profile.controller.js:221-223`.

**Fix:** server-side field allowlists by permission; do not rely on which route
the frontend normally calls.

### S05 — Medium: upload type validation trusts claimed MIME

Actual Multer memory upload accepted non-image HTML bytes named `marker.html`
claiming `image/png`. Tested at middleware level. Storage source review shows no
content-signature validation; certificate disk uploader retains original extension.
This is not proof of server-side execution/RCE or of a production stored-XSS chain.

References: `src/middlewares/upload.js:31-40,89-104`,
`src/services/storage.service.js:16-29`.

**Fix:** validate content signatures, decode/re-encode image uploads as appropriate,
restrict extensions/content types, isolate uploaded content and reject mismatches.

### S06 — High: known vulnerable multipart dependency

Root lockfile uses Multer `1.4.5-lts.2`; backend lockfile uses `1.4.5-lts.1`.
Both match the officially affected range `>=1.4.4-lts.1,<2.0.2` of
[CVE-2025-7338 / GHSA-fjgf-rc76-4x9p](https://github.com/expressjs/multer/security/advisories/GHSA-fjgf-rc76-4x9p).
The public registration endpoint parses multipart before authentication.

This is a dependency/advisory match, not a crash exploit executed here. Newer
Multer advisories also exist; upgrading only to 2.0.2 is not a claim of complete
remediation in October 2026. Choose a current supported patched version after
reviewing [official advisories](https://github.com/expressjs/multer/security/advisories)
and run upload regressions. Align root and backend deployment lockfiles.

### S07 — Medium: OTP IP limiter trusts untrusted forwarding header

After 60 attempts exhausted the original address, changing only
`X-Forwarded-For` reopened the OTP-specific middleware budget. This was 62 bounded
in-memory middleware calls, not a network flood.

Reference: `src/middlewares/otpRateLimiter.js:49-55`.

Other middleware/database attempt limits still apply on some routes, so this
does **not** imply unlimited OTP guessing. Exploitability through Vercel depends
on forwarding-header sanitization, which was outside this local test.

**Fix:** derive identity from properly configured trusted-proxy handling (`req.ip`),
not an arbitrary request header, and test both direct/proxied deployment modes.

### S08 — Medium: unbounded workout-history row request

`getWorkoutHistory` passed an attacker-selected limit of 1,000,000,000 to the
mocked persistence layer. No expensive database query was run and no exhaustion
was demonstrated. This is a missing bound, not an SQL injection finding.

Reference: `src/controllers/generator.controller.js:145-154`.

**Fix:** validate/clamp positive limits, use pagination and workload-appropriate
execution limits.

### S09 — Hardening: marketing response headers and native packaging

Fresh local production marketing responses lacked Content-Security-Policy,
X-Frame-Options, X-Content-Type-Options and Referrer-Policy. No equivalent headers
are configured in the checked-in Next/Vercel configs. Production CDN behavior
was not tested. Header absence alone is not an exploitation result.

Android source sets `allowBackup=true` and release `minifyEnabled=false`. These
are review items, not proof of data theft or insecure update signatures. The
launcher activity being exported is expected; FileProvider is not exported.
No APK was available for signature/decompilation/device interception checks.

## Coverage of the requested attack classes

| Class | Work performed / limitation |
| --- | --- |
| RCE | Backend source sink search found no matching eval/Function/child_process sinks; upload/advisory review. No RCE proved; no full dependency exploit assessment. |
| SQLi | Four raw workout query functions tested: payload stays bound as `$1`. Store coupon query also reviewed as parameterized. Not every DB query tested. |
| Zero-day | Application-specific authorization/XSS findings; no claim of novel CVE or exhaustive zero-day discovery. |
| Supply chain | Three lockfiles inspected, integrity/registry sources checked, vulnerable Multer matched to official advisory. No malicious package inserted. |
| Broken access control / IDOR | Real HTTP route/controller tests confirm S01/S03/S04. |
| Account takeover | Complete local recovery chain reaches mocked victim Auth password update (S01). |
| SSRF | Marketing image optimizer rejects local collector URL, collector gets zero hits. Six backend fetch/axios locations reviewed as fixed/configured destinations; no arbitrary user URL found in these sinks. |
| DDoS | Not performed. Bounded 12-request local throttling test only; no distributed traffic or capacity guarantee. |
| XSS | Browser execution marker at leaderboard sink; marketing query marker did not execute. |
| CSRF | Protected mutation with Origin/cookie but no bearer returns 401. Not an audit of every endpoint/auth transport. |
| Reverse engineering | Source, public bundles and Android config reviewed. No APK decompilation. |
| API exploitation | Authorization, field tampering, contact mutation, upload spoofing and query limits tested. |
| Session hijacking / token theft | Dummy-token readability under XSS shown; forged token rejected. No live session stolen. |
| Runtime manipulation | Forged client role/header did not grant super-owner. Field-level restriction bypass proved separately. |
| Insecure local storage | Browser marker could read fake bearer token; current UI stores sessions there. No real values accessed. |
| MITM | Android/default transport config source review only. Production TLS/certificate interception not tested on HTTP loopback. |
| Malicious updates | Deployment install policy/lockfiles/native build config reviewed; no update artifact modified or distributed. Signing verification needs a release APK/pipeline details. |
| Database compromise | Cross-tenant application write shown with mocked persistence. No SQL-admin takeover, RLS/grants audit or real database intrusion performed. |
| Business logic abuse | Contact recovery binding and field authorization failures demonstrated; prior legacy provisioning findings remain open. |
| Resource exhaustion | Bounded throttle test, unbounded limit evidence, dependency advisory. No memory/CPU exhaustion induced. |

## Inventory and positive controls

- Source inventory: 419 files; no private-key, `sb_secret_`, or service-role JWT
  signatures matched in scanned public sources. Narrow pattern scan only, not a
  guarantee of no secrets or an audit of Git history.
- All examined lockfile resolved registry packages had integrity values; no
  non-npm-registry resolved sources. Lifecycle scripts are inventoried, not trusted
  automatically. Vercel uses `npm install`; consider reproducible `npm ci` policy.
- No tracked `.env`, PEM, keystore or JKS found apart from `.env.example`.
- Missing bearer and forged bearer were rejected; body/query role changes did not
  grant administrator access; cookie-only cross-site mutation rejected.
- Marketing `.env`, `.git/config`, `package.json`, source path and app reset API
  paths returned 404; next query did not redirect off-site; internal image URL was
  rejected. Local results saved in `marketing-security-results.json`.

## Reproduction

```powershell
node --test m3dl-backend/tests/security-local.test.cjs
node m3dl-backend/tests/security-inventory.local.cjs
node m3dl-backend/tests/security-browser.local.cjs
# Open http://127.0.0.1:4602/ and inspect only these booleans:
# window.__xssExecuted / window.__tokenReadable
```

`marketing-security.local.cjs` requires the locally built marketing site on
127.0.0.1:4603. All reproduction identities/addresses/passwords are synthetic.
Expected security tests remain red until fixes are implemented. Do not run the
historical application-wide security runner against configured Production Auth.

## Recommended remediation order

1. Close recovery-contact takeover and cross-gym writes; verify ownership binding.
2. Fix unsafe HTML rendering and restrict private profile DTOs/privileged fields.
3. Update vulnerable multipart dependencies and validate actual upload content.
4. Fix forwarding-header identity and bound query/body workloads.
5. Resolve previously reported legacy admin provisioning and browser workflow defects.
6. Add/test response headers, review native backup/token storage, then separately
   verify staging/production-specific proxy/TLS/update settings with authorization.

No push, deploy, Production changes, or fixes to runtime source were made in this
assessment. This report is not a certificate that all listed attack classes passed.
