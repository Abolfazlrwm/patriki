-- NULL leases preserve the 0.3.1 policy for games that existed before this migration.
ALTER TABLE game_players ADD COLUMN reconnect_until TIMESTAMPTZ(3);
CREATE INDEX game_players_reconnect_until_idx ON game_players(reconnect_until);
ALTER TABLE game_sessions ADD COLUMN timeout_seat SMALLINT CHECK (timeout_seat IN (-1, 0, 1));
