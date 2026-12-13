#!/bin/sh
set -eu
# Executed by the PostgreSQL image only on a new data volume. No migration or destructive reset.
export PATRIKI_API_PASS="$(cat /run/secrets/db_api)"
psql -v ON_ERROR_STOP=1 --username "$POSTGRES_USER" --dbname "$POSTGRES_DB" <<'SQL'
\getenv api_pass PATRIKI_API_PASS
CREATE ROLE patriki_api LOGIN NOSUPERUSER NOCREATEDB NOCREATEROLE PASSWORD :'api_pass';
REVOKE CREATE ON SCHEMA public FROM PUBLIC;
GRANT CONNECT ON DATABASE patriki TO patriki_api;
GRANT USAGE ON SCHEMA public TO patriki_api;
ALTER DEFAULT PRIVILEGES FOR ROLE patriki_owner IN SCHEMA public GRANT SELECT, INSERT, UPDATE, DELETE ON TABLES TO patriki_api;
ALTER DEFAULT PRIVILEGES FOR ROLE patriki_owner IN SCHEMA public GRANT USAGE ON SEQUENCES TO patriki_api;
SQL
unset PATRIKI_API_PASS
