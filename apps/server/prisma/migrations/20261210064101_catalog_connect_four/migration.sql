-- Registers connect-four for online play. The engine itself comes from the generated server
-- registry (apps/server/src/modules/sessions/registry.generated.ts); this row is the feature flag.
INSERT INTO "games" ("id", "enabled", "min_client_version", "created_at", "updated_at")
VALUES ('connect-four', true, '0.1.0', CURRENT_TIMESTAMP, CURRENT_TIMESTAMP)
ON CONFLICT ("id") DO NOTHING;
