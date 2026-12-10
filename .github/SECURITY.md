# Security policy

## Reporting a vulnerability

Please report security problems privately through GitHub's **Report a vulnerability** button (Security → Advisories) on this repository. Do not open a public issue for a vulnerability.

Include what you found, how to reproduce it, the affected version or commit, and the impact you expect. You will get an acknowledgement within seven days.

## Supported versions

patriki is pre-release software (version 0.x). Only the latest commit on `main` receives fixes.

## Scope notes

- The development guest sign-in (`AUTH_DEV_GUEST_ENABLED`) is not an authentication method for production; the server refuses to start with it in production.
- Offline and LAN games are not verified by a server and never affect ratings.
- The design-level threat model is in [docs/SECURITY.md](../docs/SECURITY.md).
