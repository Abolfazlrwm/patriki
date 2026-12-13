ALTER TABLE user_profiles
  ADD COLUMN username VARCHAR(24),
  ADD COLUMN avatar VARCHAR(16) NOT NULL DEFAULT 'sun',
  ADD COLUMN bio VARCHAR(160) NOT NULL DEFAULT '',
  ADD COLUMN favorites TEXT[] NOT NULL DEFAULT ARRAY[]::TEXT[],
  ADD COLUMN discoverable BOOLEAN NOT NULL DEFAULT FALSE,
  ADD COLUMN share_presence BOOLEAN NOT NULL DEFAULT FALSE;
CREATE UNIQUE INDEX user_profiles_username_key ON user_profiles(username);
CREATE TABLE friendships (
  low_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE ON UPDATE CASCADE,
  high_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE ON UPDATE CASCADE,
  requester_id UUID NOT NULL,
  accepted_at TIMESTAMPTZ(3), created_at TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (low_id, high_id), CHECK (low_id < high_id), CHECK (requester_id IN (low_id, high_id))
);
CREATE INDEX friendships_high_id_idx ON friendships(high_id);
CREATE TABLE user_blocks (
  blocker_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE ON UPDATE CASCADE,
  blocked_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE ON UPDATE CASCADE,
  PRIMARY KEY (blocker_id, blocked_id), CHECK (blocker_id <> blocked_id)
);
CREATE INDEX user_blocks_blocked_id_idx ON user_blocks(blocked_id);
CREATE TABLE notifications (
  id UUID PRIMARY KEY DEFAULT uuidv7(),
  owner_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE ON UPDATE CASCADE,
  actor_id UUID REFERENCES users(id) ON DELETE SET NULL ON UPDATE CASCADE,
  kind VARCHAR(32) NOT NULL, subject_id UUID,
  created_at TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP, read_at TIMESTAMPTZ(3)
);
CREATE INDEX notifications_owner_id_id_idx ON notifications(owner_id, id DESC);
CREATE INDEX notifications_created_at_idx ON notifications(created_at);
