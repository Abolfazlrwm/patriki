# Account and game security

## Verified account mode (0.4.0 development)

Local play needs no account. The API defaults to registration disabled. On a self-managed server, `AUTH_VERIFIED_ACCOUNTS_ENABLED=true` requires a configured `AUTH_SENDMAIL_PATH` and `AUTH_MAIL_FROM`. Operate the MTA and monitor its queue; a successful handoff does not mean inbox delivery. Do not enable public registration until the operator has approved age, privacy, erasure and retention policies. The development password sandbox and verified modes are mutually exclusive. Never point the sandbox at a production database.

Registration and resend give generic acknowledgements. An unverified address cannot obtain a session. The recipient enters the emailed code **and chooses the binding password**; verification never activates an earlier claimant’s password. Existing sandbox accounts are not grandfathered in. Codes use 32 random bytes, expire in 15 minutes, are stored as digests and are consumed once under a row lock. Verification invalidates outstanding recovery and session grants. Failed mail handoffs invalidate only their own code. Resend replaces the previous code. Neither verification nor reset returns a code over HTTP.

Use at least 15 Unicode characters (up to 512 UTF-8 bytes); spaces and password managers are welcome. Passwords are neither normalized nor truncated. Argon2id uses a unique salt, 64 MiB and three passes. Access tokens live in memory; refresh cookies are Secure, HttpOnly and SameSite=Strict. Use one HTTPS origin for the browser, API and socket. Session revocation, absolute expiry and refresh-grant reuse checks apply server-side. Never log tokens, message bodies, cookies or authorization headers.

`AUTH_LOCAL_TEST_MAILBOX=true` selects a bounded, in-process test adapter. It has no HTTP reader; tests can consume a message once. This adapter and guest sign-in are refused in production. For interactive testing use an operated local test MTA.

## Reporting a security issue

Do not publish personal data, credentials or reproduction details in public issues. Contact the repository owner via GitHub’s private vulnerability reporting if enabled, or request a private contact channel without disclosing the issue. Include affected versions, expected and observed behavior, and whether data may have been exposed. If a secret was exposed, revoke and replace it; editing a log or commit is not revocation.
