-- Chat: private messages between accepted friends and lobby messages inside a room.
-- Append-only tables; a cleanup task removes rows older than the 30-day social retention window.
CREATE TABLE direct_messages (
  id UUID PRIMARY KEY DEFAULT uuidv7(),
  sender_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE ON UPDATE CASCADE,
  recipient_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE ON UPDATE CASCADE,
  body VARCHAR(480) NOT NULL,
  created_at TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  read_at TIMESTAMPTZ(3),
  CHECK (sender_id <> recipient_id)
);
CREATE INDEX direct_messages_recipient_id_id_idx ON direct_messages(recipient_id, id DESC);
CREATE INDEX direct_messages_sender_id_id_idx ON direct_messages(sender_id, id DESC);
CREATE TABLE room_messages (
  id UUID PRIMARY KEY DEFAULT uuidv7(),
  room_id UUID NOT NULL REFERENCES rooms(id) ON DELETE CASCADE ON UPDATE CASCADE,
  sender_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE ON UPDATE CASCADE,
  body VARCHAR(480) NOT NULL,
  created_at TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP
);
CREATE INDEX room_messages_room_id_id_idx ON room_messages(room_id, id DESC);
