# Known issues (MVP 0.2.0)

| # | Issue | Impact | Workaround or plan |
|---|---|---|---|
| K-01 | The desktop build has no online play | Windows users can play every game offline only | Online needs a hosted server (Q-08); the browser build works with a self-run server |
| K-02 | No real LAN play | LAN option hidden | Native LAN host in the desktop shell (post-MVP) |
| K-03 | Installers are unsigned | SmartScreen warning | Code signing (Q-09) |
| K-04 | Upgrade from 0.1.0 not tested | Unknown upgrade behavior | Uninstall 0.1.0 first; add an upgrade test |
| K-05 | No turn timers online | A player who never returns leaves the game waiting until the other resigns or leaves | Add clocks and abandonment rules |
| K-06 | Waiting rooms are not expired | Old room codes stay valid until left | Add room expiry |
| K-07 | Hangman has no computer opponent | Two players needed | Curated Persian and English word lists (Q-07) |
| K-08 | Local and AI games are not saved | Closing the app ends the game | Persist local sessions |
| K-09 | One intermittent HTTP 500 during a parallel account-registration browser test | Seen once in six full Playwright runs; not reproduced with diagnostics enabled | Keep the diagnostic procedure; investigate under load |
| K-10 | AI strength is modest in chess, checkers and backgammon | Strong players will win easily at "expert" | Deeper search or opening data; Stockfish only after Q-15 |
| K-11 | Persian game text has no native editorial review | Some wording is formal in places and informal in others | Persian editor (Q-17) |
| K-12 | No ready step or rematch in online rooms | The game starts when the room is full; a new room is needed for another game | Add ready state and rematch |
| K-13 | Backgammon and Ludo use house move limits | A game that reaches the limit is decided by progress | Limits are far above normal game length and are shown in the rules |
