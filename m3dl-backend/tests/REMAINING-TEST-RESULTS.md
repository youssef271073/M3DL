# Additional local test results — 2026-10-23

No application runtime files changed during this test pass. No Production
settings, account operations, push, or deployment. All Auth operations in tests
were mocks. The browser server used real HTML/JS with synthetic API responses.

## Results

| Suite | Passed | Failed |
| --- | ---: | ---: |
| Service/controller/recovery route isolated suite, including two new checks | 38 | 0 |
| Browser recovery page | 12 | 1 |
| Browser standalone confirmation | 6 | 1 |
| Browser registration + confirmation | 7 | 0 |
| Browser registration with delivery failure | 5 | 0 |
| Browser coach confirmation redirect to coach login | 1 | 0 |
| Legacy admin provisioning controllers | 1 | 6 |

Browser total: 31/33 assertions passed. The successful-resend cooldown assertion
was not counted, because the resend request failed before reaching the API.
The previously passed real PostgreSQL tests were not rerun: persistence code
did not change in this test pass.

## Confirmed defects

1. `www/forgot-password.html`: the resend button has no `.btn-text` or
   `.btn-loader`. `setLoading()` dereferences those missing elements and throws
   before the handler's `try` block. The API request never happens and the button
   stays disabled. Browser observed `Cannot set properties of null (setting 'hidden')`.
2. `www/verify-email.html`: the email field is readonly and sourced solely from
   `localStorage.pendingEmail`. Opening the verification link from login on a
   clean browser leaves a blank, uneditable email field.
3. `owner-application.controller.js::approveApplication`: accepts a password
   selected by the administrator, creates pre-confirmed Auth, returns the password
   in the response, and attempts new Auth creation even when `createdUserId`
   already identifies an existing applicant. The mocked test demonstrates the
   attempted creation; it does not claim a live duplicate account was created.
4. `owner-actions.controller.js::createTrainee`: uses the administrator-supplied
   password and pre-confirms the mailbox. This violates the member-owned password
   and mailbox-verification requirements.

Both legacy endpoints remain registered in `src/routes/index.js`. Their tests
execute controllers with mocked persistence/Auth, not database-schema validation.
The revised create-coach controller passed: random undisclosed initial password,
unconfirmed mailbox, and no password returned to the administrator.

## Additional successful checks

- Actual local HTTP server accepts a request without responding: the configured
  timeout aborts within the bound and does not attempt Resend.
- Tampered and expired reset capabilities cannot be consumed.
- Browser recovery uses the nested resetToken as the correct Authorization value;
  wrong/expired OTP, send failure, 429, password mismatch, and Auth failure behave
  as expected. Auth failure clears the password inputs and offers a fresh code.
- Registration shows the verification modal, never persists the password, and
  stores no session until the simulated email confirmation succeeds.

## Blocked checks

Real SMTP2GO delivery is not tested: the local `.env` has neither
`SMTP2GO_API_KEY` nor `SMTP2GO_FROM`. No key values were printed. Provider-approved
sender setup and a controlled recipient are required before a real delivery test.
These results are not approval to deploy.
