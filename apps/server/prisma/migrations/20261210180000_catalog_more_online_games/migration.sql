-- Enables online play for nine more two-player games (0.3.0): five MVP games that were local-only
-- and the new strategy games plus Mastermind. Each row is the feature flag: a game is playable
-- online only when its engine declares modes.online AND its row is enabled. Rooms start when every
-- seat (players.max) is taken, so games for up to four players stay offline for now.
INSERT INTO "games" ("id", "enabled", "min_client_version", "created_at", "updated_at")
VALUES
  ('backgammon', true, '0.3.0', CURRENT_TIMESTAMP, CURRENT_TIMESTAMP),
  ('mancala', true, '0.3.0', CURRENT_TIMESTAMP, CURRENT_TIMESTAMP),
  ('dots-and-boxes', true, '0.3.0', CURRENT_TIMESTAMP, CURRENT_TIMESTAMP),
  ('nim', true, '0.3.0', CURRENT_TIMESTAMP, CURRENT_TIMESTAMP),
  ('dominoes', true, '0.3.0', CURRENT_TIMESTAMP, CURRENT_TIMESTAMP),
  ('hex', true, '0.3.0', CURRENT_TIMESTAMP, CURRENT_TIMESTAMP),
  ('quoridor', true, '0.3.0', CURRENT_TIMESTAMP, CURRENT_TIMESTAMP),
  ('go', true, '0.3.0', CURRENT_TIMESTAMP, CURRENT_TIMESTAMP),
  ('mastermind', true, '0.3.0', CURRENT_TIMESTAMP, CURRENT_TIMESTAMP)
ON CONFLICT ("id") DO NOTHING;
