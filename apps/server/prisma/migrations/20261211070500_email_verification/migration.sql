-- Existing accounts are not assumed to own their email address.
ALTER TABLE email_credentials
  ADD COLUMN verification_hash CHAR(64),
  ADD COLUMN verification_expires_at TIMESTAMPTZ(3),
  ADD CONSTRAINT verification_pair CHECK ((verification_hash IS NULL) = (verification_expires_at IS NULL));
CREATE UNIQUE INDEX email_credentials_verification_hash_key ON email_credentials(verification_hash);
