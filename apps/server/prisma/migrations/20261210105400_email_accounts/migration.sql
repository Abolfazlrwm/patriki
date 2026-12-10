BEGIN;
CREATE TABLE email_credentials (
  user_id uuid PRIMARY KEY REFERENCES users(id) ON DELETE CASCADE,
  email varchar(254) NOT NULL UNIQUE CHECK (email = lower(email)),
  password_hash varchar(160) NOT NULL,
  email_verified_at timestamptz(3),
  reset_hash char(64) UNIQUE,
  reset_expires_at timestamptz(3),
  CHECK ((reset_hash IS NULL) = (reset_expires_at IS NULL))
);
CREATE TABLE auth_sessions (
  id uuid PRIMARY KEY DEFAULT uuidv7(),
  user_id uuid NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  created_at timestamptz(3) NOT NULL DEFAULT now(),
  expires_at timestamptz(3) NOT NULL,
  revoked_at timestamptz(3)
);
CREATE INDEX auth_sessions_user_id_revoked_at_idx ON auth_sessions(user_id, revoked_at);
CREATE TABLE refresh_grants (
  digest char(64) PRIMARY KEY,
  session_id uuid NOT NULL REFERENCES auth_sessions(id) ON DELETE CASCADE,
  consumed_at timestamptz(3)
);
CREATE INDEX refresh_grants_session_id_idx ON refresh_grants(session_id);
CREATE UNIQUE INDEX refresh_grants_one_current ON refresh_grants(session_id) WHERE consumed_at IS NULL;
COMMIT;
