-- Separate database for the server integration tests (apps/server/test), so tests never touch
-- development data. Runs once, when the volume is first initialized.
CREATE DATABASE patriki_test OWNER patriki;
