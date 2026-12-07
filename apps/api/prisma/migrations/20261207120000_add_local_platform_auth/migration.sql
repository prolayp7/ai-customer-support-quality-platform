-- Add local NestJS authentication persistence to the control plane.
-- Additive migration: existing platform tables and records are preserved.

CREATE TABLE "app"."platform_user_credentials" (
    "id" UUID NOT NULL,
    "platform_user_id" UUID NOT NULL,
    "password_hash" VARCHAR(255) NOT NULL,
    "password_changed_at" TIMESTAMPTZ(6),
    "failed_login_attempts" INTEGER NOT NULL DEFAULT 0,
    "locked_until" TIMESTAMPTZ(6),
    "password_reset_required" BOOLEAN NOT NULL DEFAULT false,
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(6) NOT NULL,
    CONSTRAINT "platform_user_credentials_pkey" PRIMARY KEY ("id")
);
CREATE UNIQUE INDEX "uq_platform_user_credentials_user"
ON "app"."platform_user_credentials"("platform_user_id");
ALTER TABLE "app"."platform_user_credentials"
ADD CONSTRAINT "platform_user_credentials_platform_user_id_fkey"
FOREIGN KEY ("platform_user_id") REFERENCES "app"."platform_users"("id")
ON DELETE RESTRICT ON UPDATE CASCADE;

CREATE TABLE "app"."platform_user_sessions" (
    "id" UUID NOT NULL,
    "platform_user_id" UUID NOT NULL,
    "token_family_id" UUID NOT NULL,
    "refresh_token_hash" VARCHAR(255) NOT NULL,
    "user_agent" VARCHAR(1000),
    "ip_address" INET,
    "expires_at" TIMESTAMPTZ(6) NOT NULL,
    "last_used_at" TIMESTAMPTZ(6),
    "revoked_at" TIMESTAMPTZ(6),
    "revoke_reason" VARCHAR(100),
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(6) NOT NULL,
    CONSTRAINT "platform_user_sessions_pkey" PRIMARY KEY ("id")
);
CREATE UNIQUE INDEX "uq_platform_user_sessions_refresh_hash"
ON "app"."platform_user_sessions"("refresh_token_hash");
CREATE INDEX "ix_platform_user_sessions_user_revoked"
ON "app"."platform_user_sessions"("platform_user_id", "revoked_at");
CREATE INDEX "ix_platform_user_sessions_token_family"
ON "app"."platform_user_sessions"("token_family_id");
CREATE INDEX "ix_platform_user_sessions_expires_at"
ON "app"."platform_user_sessions"("expires_at");
ALTER TABLE "app"."platform_user_sessions"
ADD CONSTRAINT "platform_user_sessions_platform_user_id_fkey"
FOREIGN KEY ("platform_user_id") REFERENCES "app"."platform_users"("id")
ON DELETE RESTRICT ON UPDATE CASCADE;

CREATE TABLE "app"."platform_auth_events" (
    "id" UUID NOT NULL,
    "actor_platform_user_id" UUID,
    "event_type" VARCHAR(100) NOT NULL,
    "outcome" VARCHAR(30) NOT NULL,
    "source_ip" INET,
    "user_agent" VARCHAR(1000),
    "correlation_id" VARCHAR(150),
    "metadata" JSONB,
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "platform_auth_events_pkey" PRIMARY KEY ("id")
);
CREATE INDEX "ix_platform_auth_events_actor_created"
ON "app"."platform_auth_events"("actor_platform_user_id", "created_at");
CREATE INDEX "ix_platform_auth_events_type_created"
ON "app"."platform_auth_events"("event_type", "created_at");
CREATE INDEX "ix_platform_auth_events_outcome_created"
ON "app"."platform_auth_events"("outcome", "created_at");
CREATE INDEX "ix_platform_auth_events_created_at"
ON "app"."platform_auth_events"("created_at");
ALTER TABLE "app"."platform_auth_events"
ADD CONSTRAINT "platform_auth_events_actor_platform_user_id_fkey"
FOREIGN KEY ("actor_platform_user_id") REFERENCES "app"."platform_users"("id")
ON DELETE SET NULL ON UPDATE CASCADE;
