ALTER TYPE room_visibility ADD VALUE 'invite';
ALTER TABLE rooms ADD COLUMN manual_start BOOLEAN NOT NULL DEFAULT FALSE;
ALTER TABLE rooms ADD COLUMN expires_at TIMESTAMPTZ(3);
UPDATE rooms SET expires_at=created_at + INTERVAL '1 hour';
ALTER TABLE rooms ALTER COLUMN expires_at SET NOT NULL, ALTER COLUMN expires_at SET DEFAULT (now() + INTERVAL '1 hour');
CREATE INDEX rooms_status_expires_at_idx ON rooms(status, expires_at);
ALTER TABLE room_members ADD COLUMN ready BOOLEAN NOT NULL DEFAULT FALSE;
CREATE TABLE room_permissions (
  room_id UUID NOT NULL REFERENCES rooms(id) ON DELETE CASCADE ON UPDATE CASCADE,
  user_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE ON UPDATE CASCADE,
  invited BOOLEAN NOT NULL,
  expires_at TIMESTAMPTZ(3) NOT NULL,
  PRIMARY KEY (room_id, user_id)
);
CREATE INDEX room_permissions_user_id_expires_at_idx ON room_permissions(user_id, expires_at);
