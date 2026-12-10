# Multiplayer status

| Mode | Status in 0.2.0 | Transport and authority | Evidence |
|---|---|---|---|
| Against the computer | Released, all 14 AI games | On-device `LocalAuthority`; the AI runs in a Web Worker and only proposes actions, which the session validates | Unit tests per game; Playwright; installed-app check |
| Local (same device) | Released, all 15 games | `LocalAuthority`; hidden-information games give each seat its own connection that sees only that seat's view, behind a hand-over screen | `packages/net/test/local-seats.test.ts`; Playwright hand-over test |
| Online | Working with a self-run server; **browser build only** | NestJS + Socket.IO namespace `/play`; server-authoritative sessions, PostgreSQL action log, Redis snapshots | `apps/server/test/multigame.test.ts`; Playwright two-browser test |
| LAN | **Not released (hidden)** | `LanHostAuthority` and join protocol exist and pass in-memory tests; no native host in the desktop shell | `packages/net/test/net.test.ts` (in memory only) |

## Online games

Connect Four (Four in a Row), Tic-Tac-Toe, Gomoku, Reversi, Checkers, Chess, Battleship and Rock
Paper Scissors. A game is playable online only when its engine declares online support **and** its
row in the `games` table is enabled (migration `20261210140000_catalog_mvp_online_games`). The
server's public `GET /games` lists exactly these eight. The other seven games are local and AI only.

### Room flow

1. Sign in: an account session (email and password, from the account page) or, on development and
   test servers only, a guest name (`AUTH_DEV_GUEST_ENABLED=true`; refused in production).
2. Create a room for a game (`POST /rooms`) and share its code, or join with a code
   (`POST /rooms/join`; codes are normalized, so case and spaces do not matter).
3. The lobby (`GET /rooms/:id`, polled) shows the code and the player list. The game starts
   automatically when the room is full; there is no separate ready step in this version.
4. Both clients join the session over Socket.IO. Every action is validated by the server's copy of
   the rules with the acting seat taken from the database membership, never from the message.
5. Disconnects are announced to the other player (presence). Socket.IO reconnects automatically and
   the client joins again and receives a fresh snapshot.
6. Resign at any time in a two-player game; leaving the room (`POST /rooms/:id/leave`) during a
   game makes the server resign for the leaver. A finished game closes its room, so the code stops
   working. Leaving a waiting room frees the seat, passes the host role on, or closes an empty room.

### What the two-client server tests prove

For each of the eight games, two independent Socket.IO clients join through the real HTTP API and
play using the game AI on their own views only. Each test checks seats and names, that both clients
receive the same verified result, the stored result row and move count, that the room is closed and
its code rejected afterwards. Additional tests cover: Battleship fleets and Rock Paper Scissors
choices never reaching the opponent before they are revealed; out-of-turn, invalid and repeated
actions rejected without changing the stored log; disconnect presence, reconnect to the same state
and forfeit on leave; leaving and closing a waiting room.

## Not yet available

- A public server, so the Windows desktop build has no online entry (hosting is Q-08).
- Matchmaking, friends, chat, spectators, rematch in the same room and ratings.
- Turn timers: an opponent who disconnects and never returns leaves the game waiting until the other
  player resigns or leaves.
- Stale waiting rooms are not expired automatically.
