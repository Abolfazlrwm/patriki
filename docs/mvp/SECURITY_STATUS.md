# Security status (MVP 0.2.0)

This milestone adds games, rooms and UI; the account and session design from the 0.1.0 release
review is unchanged. See [SECURITY_RELEASE_REVIEW.md](../release/SECURITY_RELEASE_REVIEW.md).

## Controls verified in this milestone

- **Authority:** every online action is validated by the server's copy of the game rules; the
  acting seat comes from the database membership, never from the client. Clients cannot submit
  results; the server decides and stores them (tested for all eight online games).
- **Hidden information:** views are computed per seat. Tests check that Battleship fleets,
  Dominoes hands, Rock Paper Scissors choices and Hangman words never reach the opponent (unit,
  server and local per-seat tests). Dice and shuffles come from a server-side seed whose
  commitment is stored before play; clients never see the RNG state.
- **Restore integrity:** stored states are action logs replayed through the rules, so a forged
  or impossible log is rejected (tested per game). Every log has a maximum length.
- **Abuse limits:** payload size limits, per-connection action and message rate limits,
  idempotent retries, rejection of out-of-turn and invalid actions (tested).
- **Rooms:** room views are visible to members only (non-members get the same 404 as a missing
  room); leaving is audited; a finished game closes its room.
- **Guests:** development guest sign-in stays disabled unless `AUTH_DEV_GUEST_ENABLED=true`, and the
  configuration refuses it in production.
- **Desktop:** the Tauri capability lockdown is unchanged and re-tested (commands outside the
  capability are refused); the desktop build does not connect to any server.
- **Dependencies:** no known vulnerabilities (`pnpm audit` against npmjs); all production
  licenses on the allow-list; one new production dependency (`socket.io-client` 4.8.4, MIT).

## Open risks

| Risk | Level | Note |
|---|---|---|
| No turn timers or abandonment rules online | Medium | Griefing by stalling; no rating impact because ratings are off |
| Room codes can be shared publicly | Low | Private rooms only; codes stop working when the game ends |
| Unsigned installers | Medium | Users cannot verify the publisher beyond the published SHA-256 |
| Public account service still gated | Not a defect | Email ownership, Q-11, Q-13, Q-14, mail provider and hosting are undecided |
