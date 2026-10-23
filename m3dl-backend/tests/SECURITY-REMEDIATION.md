# Isolated security remediation — 2026-10-23

Supersedes the open-finding status in `SECURITY-LOCAL-REPORT.md` and the browser /
legacy failure status in `REMAINING-TEST-RESULTS.md`. Those files retain the original
assessment evidence. All changes remain local; no push/deployment or real account
operation was performed.

## Changes

- **S01:** coach profile updates, featured changes and admin recovery now enforce
  the existing gym scope guard using the **CoachProfile ID**, not the User ID.
  General profile editing cannot change email. Recovery checks the linked Auth
  identity's verified mailbox through `getUserById` at issuance, OTP verification
  and consumption. Reset capabilities resolve their stored userId, with no email
  lookup fallback to another identity. A changed or unconfirmed Auth email fails
  closed. Auth provider calls are mocked in tests.
- **S02:** both leaderboard HTML rendering paths escape names; rank/streak/score
  are converted to numbers. Browser proof now renders the payload as text with no
  injected element or marker execution. Existing localStorage session storage has
  not been redesigned; this fixes the demonstrated injection path, not every
  potential XSS in the application.
- **S03:** public coach profile uses an explicit safe response allowlist; unrelated
  users cannot receive salary, contact details, activity or trainee identities.
  Owner private access requires gym scope; coach self-access is preserved.
- **S04:** websiteVisible in general updates requires super_owner; tested even
  when the requesting owner belongs to the same gym.
- **S05:** all exported upload parsers validate content signatures/structure and
  matching extensions before controllers run. Certificate files are validated in
  bounded memory before disk writes, using random names and canonical extensions.
  Avatar/registration uploads reject PDF. Added multipart field/part/file limits.
  This is format validation, not antivirus scanning or a full image/PDF decoder.
- **S06:** root/backend Multer manifests and lockfiles pinned to **2.5.0**; installed
  copies verified. Official advisories reviewed through GHSA-q7qp-rjg7-q26m, whose
  fixed version is 2.5.0. Installation used `--ignore-scripts`.
- **S07:** OTP limiter uses Express req.ip / socket address, never directly trusts
  a client forwarding header. Actual production proxy behavior still needs staged
  verification.
- **S08:** workout history is bounded to 1–100 rows with default 10 for invalid
  input, instead of forwarding an arbitrary limit.
- **S09:** marketing adds CSP, frame denial, nosniff and Referrer-Policy; removes
  X-Powered-By. CSP retains inline scripts/styles for static Next hydration, so it
  is not a nonce-based strict CSP. Android backup disabled in source. No APK signing,
  obfuscation or device-level security claims are made.

Also fixed the earlier legacy workflows: owner approval preserves linked owner
Auth identities, never returns/admin-selects a password, and never preconfirms
mailboxes. New legacy accounts have undisclosed random initial passwords. Owner
trainee creation follows the same rule. UI password-entry/display was removed
from these administrator screens; users confirm email then use self-service
recovery to choose their own password. Existing owners retain their password.

Fixed recovery resend loading/cooldown (including repeated timer creation) and
made standalone verification email editable when entered from a clean browser.

## Verification

| Check | Result |
| --- | --- |
| Core email/OTP/recovery isolated suite | 38/38 passed |
| Local security HTTP/controller suite | 18/18 passed (original 13 plus positive/negative regressions) |
| Legacy provisioning suite | 7/7 passed |
| Browser recovery against synthetic API | 14/14 passed |
| Browser standalone verification against synthetic API | 7/7 passed |
| Browser original XSS payload | No execution; no injected img; rendered as text |
| Marketing production build and TypeScript | Passed |
| Marketing local security checks | 11/11 passed, including header assertions |
| Four changed HTML inline script syntax checks | Passed |

Security regressions include legitimate same-gym updates, private owner reads,
same-gym forbidden email/visibility edits, previously corrupted application email,
canonical mailbox recovery, Auth email changes after token issuance, token replay,
unconfirmed mailbox rejection, genuine PNG uploads and extension spoofing.

Run backend checks without application bootstrap:

```powershell
node --test m3dl-backend/tests/security-local.test.cjs m3dl-backend/tests/email-review.isolated.test.cjs m3dl-backend/tests/legacy-provisioning.isolated.test.cjs
```

The expected forged-forwarding-header warning in the isolated general-limiter
test and VM Promise deprecation warning do not represent test failures.

## Deployment gate / limitations

These results cover local source with synthetic Auth/DB/email. Real SMTP2GO
delivery is still blocked on private credentials and approved sender setup.
Production deployment, live TLS/proxy verification and APK release validation
require separate authorized checks. No schema migrations or new dependencies
were introduced (Multer is an existing dependency update).
