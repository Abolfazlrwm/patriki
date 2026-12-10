-- Enables online play for the seven MVP games that join connect-four online (0.2.0). As with
-- connect-four, the engines come from the generated server registry and each row is the feature
-- flag: a game is playable online only when its engine declares modes.online AND its row is enabled.
INSERT INTO "games" ("id", "enabled", "min_client_version", "created_at", "updated_at")
VALUES
  ('tic-tac-toe', true, '0.2.0', CURRENT_TIMESTAMP, CURRENT_TIMESTAMP),
  ('gomoku', true, '0.2.0', CURRENT_TIMESTAMP, CURRENT_TIMESTAMP),
  ('reversi', true, '0.2.0', CURRENT_TIMESTAMP, CURRENT_TIMESTAMP),
  ('checkers', true, '0.2.0', CURRENT_TIMESTAMP, CURRENT_TIMESTAMP),
  ('chess', true, '0.2.0', CURRENT_TIMESTAMP, CURRENT_TIMESTAMP),
  ('battleship', true, '0.2.0', CURRENT_TIMESTAMP, CURRENT_TIMESTAMP),
  ('rock-paper-scissors', true, '0.2.0', CURRENT_TIMESTAMP, CURRENT_TIMESTAMP)
ON CONFLICT ("id") DO NOTHING;
