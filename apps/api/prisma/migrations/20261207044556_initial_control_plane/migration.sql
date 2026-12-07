-- CreateTable
CREATE TABLE "platform_users" (
    "id" UUID NOT NULL,
    "identity_issuer" VARCHAR(500) NOT NULL,
    "identity_subject" VARCHAR(500) NOT NULL,
    "email" VARCHAR(320),
    "display_name" VARCHAR(200),
    "status" VARCHAR(30) NOT NULL DEFAULT 'ACTIVE',
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(6) NOT NULL,

    CONSTRAINT "platform_users_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "tenants" (
    "id" UUID NOT NULL,
    "name" VARCHAR(200) NOT NULL,
    "slug" VARCHAR(100) NOT NULL,
    "status" VARCHAR(30) NOT NULL DEFAULT 'PENDING',
    "default_timezone" VARCHAR(100) NOT NULL DEFAULT 'UTC',
    "default_locale" VARCHAR(20) NOT NULL DEFAULT 'en',
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(6) NOT NULL,
    "activated_at" TIMESTAMPTZ(6),
    "suspended_at" TIMESTAMPTZ(6),
    "deleted_at" TIMESTAMPTZ(6),

    CONSTRAINT "tenants_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "tenant_memberships" (
    "id" UUID NOT NULL,
    "tenant_id" UUID NOT NULL,
    "platform_user_id" UUID NOT NULL,
    "status" VARCHAR(30) NOT NULL DEFAULT 'INVITED',
    "joined_at" TIMESTAMPTZ(6),
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(6) NOT NULL,

    CONSTRAINT "tenant_memberships_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "tenant_invitations" (
    "id" UUID NOT NULL,
    "tenant_id" UUID NOT NULL,
    "invited_by_platform_user_id" UUID NOT NULL,
    "email" VARCHAR(320) NOT NULL,
    "token_hash" VARCHAR(255) NOT NULL,
    "status" VARCHAR(30) NOT NULL DEFAULT 'PENDING',
    "expires_at" TIMESTAMPTZ(6) NOT NULL,
    "accepted_at" TIMESTAMPTZ(6),
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "tenant_invitations_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "tenant_roles" (
    "id" UUID NOT NULL,
    "tenant_id" UUID NOT NULL,
    "code" VARCHAR(100) NOT NULL,
    "name" VARCHAR(150) NOT NULL,
    "is_system" BOOLEAN NOT NULL DEFAULT false,
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "tenant_roles_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "tenant_permissions" (
    "id" UUID NOT NULL,
    "tenant_id" UUID NOT NULL,
    "code" VARCHAR(150) NOT NULL,
    "description" TEXT,

    CONSTRAINT "tenant_permissions_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "tenant_membership_roles" (
    "tenant_id" UUID NOT NULL,
    "membership_id" UUID NOT NULL,
    "role_id" UUID NOT NULL,
    "assigned_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "assigned_by_platform_user_id" UUID,

    CONSTRAINT "tenant_membership_roles_pkey" PRIMARY KEY ("tenant_id","membership_id","role_id")
);

-- CreateTable
CREATE TABLE "tenant_role_permissions" (
    "tenant_id" UUID NOT NULL,
    "role_id" UUID NOT NULL,
    "permission_id" UUID NOT NULL,

    CONSTRAINT "tenant_role_permissions_pkey" PRIMARY KEY ("tenant_id","role_id","permission_id")
);

-- CreateTable
CREATE TABLE "tenant_domains" (
    "id" UUID NOT NULL,
    "tenant_id" UUID NOT NULL,
    "domain" VARCHAR(253) NOT NULL,
    "is_primary" BOOLEAN NOT NULL DEFAULT false,
    "verification_status" VARCHAR(30) NOT NULL DEFAULT 'PENDING',
    "verified_at" TIMESTAMPTZ(6),
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "tenant_domains_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "database_clusters" (
    "id" UUID NOT NULL,
    "name" VARCHAR(150) NOT NULL,
    "environment" VARCHAR(30) NOT NULL,
    "provider" VARCHAR(80) NOT NULL,
    "region" VARCHAR(100) NOT NULL,
    "endpoint_secret_reference" VARCHAR(500) NOT NULL,
    "status" VARCHAR(30) NOT NULL DEFAULT 'ACTIVE',
    "connection_budget" INTEGER NOT NULL DEFAULT 100,
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(6) NOT NULL,

    CONSTRAINT "database_clusters_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "tenant_database_placements" (
    "id" UUID NOT NULL,
    "tenant_id" UUID NOT NULL,
    "database_cluster_id" UUID NOT NULL,
    "database_name" VARCHAR(150) NOT NULL,
    "runtime_secret_reference" VARCHAR(500) NOT NULL,
    "migration_secret_reference" VARCHAR(500) NOT NULL,
    "status" VARCHAR(30) NOT NULL DEFAULT 'PROVISIONING',
    "is_current" BOOLEAN NOT NULL DEFAULT true,
    "placement_version" INTEGER NOT NULL DEFAULT 1,
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "retired_at" TIMESTAMPTZ(6),

    CONSTRAINT "tenant_database_placements_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "tenant_provisioning_jobs" (
    "id" UUID NOT NULL,
    "tenant_id" UUID NOT NULL,
    "operation" VARCHAR(80) NOT NULL,
    "status" VARCHAR(30) NOT NULL DEFAULT 'PENDING',
    "idempotency_key" VARCHAR(255),
    "attempt_count" INTEGER NOT NULL DEFAULT 0,
    "requested_by_platform_user_id" UUID,
    "started_at" TIMESTAMPTZ(6),
    "completed_at" TIMESTAMPTZ(6),
    "last_error" TEXT,
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(6) NOT NULL,

    CONSTRAINT "tenant_provisioning_jobs_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "tenant_provisioning_steps" (
    "id" UUID NOT NULL,
    "provisioning_job_id" UUID NOT NULL,
    "step_key" VARCHAR(120) NOT NULL,
    "status" VARCHAR(30) NOT NULL DEFAULT 'PENDING',
    "input_metadata" JSONB,
    "output_metadata" JSONB,
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(6) NOT NULL,

    CONSTRAINT "tenant_provisioning_steps_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "tenant_provisioning_step_attempts" (
    "id" UUID NOT NULL,
    "provisioning_step_id" UUID NOT NULL,
    "attempt_number" INTEGER NOT NULL,
    "status" VARCHAR(30) NOT NULL DEFAULT 'RUNNING',
    "started_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "completed_at" TIMESTAMPTZ(6),
    "error_message" TEXT,

    CONSTRAINT "tenant_provisioning_step_attempts_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "tenant_migration_runs" (
    "id" UUID NOT NULL,
    "tenant_id" UUID NOT NULL,
    "placement_id" UUID NOT NULL,
    "migration_version" VARCHAR(150) NOT NULL,
    "checksum" VARCHAR(255) NOT NULL,
    "status" VARCHAR(30) NOT NULL DEFAULT 'PENDING',
    "initiated_by_platform_user_id" UUID,
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "tenant_migration_runs_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "tenant_migration_attempts" (
    "id" UUID NOT NULL,
    "migration_run_id" UUID NOT NULL,
    "attempt_number" INTEGER NOT NULL,
    "status" VARCHAR(30) NOT NULL DEFAULT 'RUNNING',
    "started_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "completed_at" TIMESTAMPTZ(6),
    "error_message" TEXT,

    CONSTRAINT "tenant_migration_attempts_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "platform_roles" (
    "id" UUID NOT NULL,
    "code" VARCHAR(100) NOT NULL,
    "name" VARCHAR(150) NOT NULL,
    "description" TEXT,

    CONSTRAINT "platform_roles_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "platform_permissions" (
    "id" UUID NOT NULL,
    "code" VARCHAR(150) NOT NULL,
    "description" TEXT,

    CONSTRAINT "platform_permissions_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "platform_user_roles" (
    "platform_user_id" UUID NOT NULL,
    "platform_role_id" UUID NOT NULL,
    "assigned_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "assigned_by" UUID,

    CONSTRAINT "platform_user_roles_pkey" PRIMARY KEY ("platform_user_id","platform_role_id")
);

-- CreateTable
CREATE TABLE "platform_role_permissions" (
    "platform_role_id" UUID NOT NULL,
    "platform_permission_id" UUID NOT NULL,

    CONSTRAINT "platform_role_permissions_pkey" PRIMARY KEY ("platform_role_id","platform_permission_id")
);

-- CreateTable
CREATE TABLE "platform_audit_logs" (
    "id" UUID NOT NULL,
    "actor_platform_user_id" UUID,
    "tenant_id" UUID,
    "action" VARCHAR(150) NOT NULL,
    "resource_type" VARCHAR(100) NOT NULL,
    "resource_id" VARCHAR(255),
    "outcome" VARCHAR(30) NOT NULL,
    "source_ip" INET,
    "correlation_id" VARCHAR(150),
    "metadata" JSONB,
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "platform_audit_logs_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "ix_platform_users_email" ON "platform_users"("email");

-- CreateIndex
CREATE INDEX "ix_platform_users_status" ON "platform_users"("status");

-- CreateIndex
CREATE UNIQUE INDEX "uq_platform_user_identity" ON "platform_users"("identity_issuer", "identity_subject");

-- CreateIndex
CREATE UNIQUE INDEX "uq_tenants_slug" ON "tenants"("slug");

-- CreateIndex
CREATE INDEX "ix_tenants_status" ON "tenants"("status");

-- CreateIndex
CREATE INDEX "ix_tenant_memberships_platform_user" ON "tenant_memberships"("platform_user_id");

-- CreateIndex
CREATE INDEX "ix_tenant_memberships_tenant_status" ON "tenant_memberships"("tenant_id", "status");

-- CreateIndex
CREATE UNIQUE INDEX "uq_tenant_memberships_id_tenant" ON "tenant_memberships"("id", "tenant_id");

-- CreateIndex
CREATE UNIQUE INDEX "uq_tenant_membership_user" ON "tenant_memberships"("tenant_id", "platform_user_id");

-- CreateIndex
CREATE UNIQUE INDEX "uq_tenant_invitations_token_hash" ON "tenant_invitations"("token_hash");

-- CreateIndex
CREATE INDEX "ix_tenant_invitations_status_expiry" ON "tenant_invitations"("tenant_id", "status", "expires_at");

-- CreateIndex
CREATE INDEX "ix_tenant_invitations_email" ON "tenant_invitations"("email");

-- CreateIndex
CREATE INDEX "ix_tenant_roles_tenant" ON "tenant_roles"("tenant_id");

-- CreateIndex
CREATE UNIQUE INDEX "uq_tenant_roles_id_tenant" ON "tenant_roles"("id", "tenant_id");

-- CreateIndex
CREATE UNIQUE INDEX "uq_tenant_role_code" ON "tenant_roles"("tenant_id", "code");

-- CreateIndex
CREATE INDEX "ix_tenant_permissions_tenant" ON "tenant_permissions"("tenant_id");

-- CreateIndex
CREATE UNIQUE INDEX "uq_tenant_permissions_id_tenant" ON "tenant_permissions"("id", "tenant_id");

-- CreateIndex
CREATE UNIQUE INDEX "uq_tenant_permission_code" ON "tenant_permissions"("tenant_id", "code");

-- CreateIndex
CREATE INDEX "ix_tenant_membership_roles_membership" ON "tenant_membership_roles"("membership_id", "tenant_id");

-- CreateIndex
CREATE INDEX "ix_tenant_membership_roles_role" ON "tenant_membership_roles"("role_id", "tenant_id");

-- CreateIndex
CREATE INDEX "ix_tenant_membership_roles_assigner" ON "tenant_membership_roles"("assigned_by_platform_user_id");

-- CreateIndex
CREATE INDEX "ix_tenant_role_permissions_role" ON "tenant_role_permissions"("role_id", "tenant_id");

-- CreateIndex
CREATE INDEX "ix_tenant_role_permissions_permission" ON "tenant_role_permissions"("permission_id", "tenant_id");

-- CreateIndex
CREATE UNIQUE INDEX "uq_tenant_domain_normalized" ON "tenant_domains"("domain");

-- CreateIndex
CREATE INDEX "ix_tenant_domains_tenant" ON "tenant_domains"("tenant_id");

-- CreateIndex
CREATE INDEX "ix_tenant_domains_verification_status" ON "tenant_domains"("verification_status");

-- CreateIndex
CREATE UNIQUE INDEX "uq_database_clusters_name" ON "database_clusters"("name");

-- CreateIndex
CREATE INDEX "ix_database_clusters_environment_status" ON "database_clusters"("environment", "status");

-- CreateIndex
CREATE INDEX "ix_tenant_database_placements_tenant_status" ON "tenant_database_placements"("tenant_id", "status");

-- CreateIndex
CREATE INDEX "ix_tenant_database_placements_cluster" ON "tenant_database_placements"("database_cluster_id");

-- CreateIndex
CREATE UNIQUE INDEX "uq_tenant_database_placements_id_tenant" ON "tenant_database_placements"("id", "tenant_id");

-- CreateIndex
CREATE UNIQUE INDEX "uq_cluster_database_name" ON "tenant_database_placements"("database_cluster_id", "database_name");

-- CreateIndex
CREATE UNIQUE INDEX "uq_tenant_placement_version" ON "tenant_database_placements"("tenant_id", "placement_version");

-- CreateIndex
CREATE INDEX "ix_tenant_provisioning_jobs_tenant_status" ON "tenant_provisioning_jobs"("tenant_id", "status");

-- CreateIndex
CREATE INDEX "ix_tenant_provisioning_jobs_status_created" ON "tenant_provisioning_jobs"("status", "created_at");

-- CreateIndex
CREATE INDEX "ix_tenant_provisioning_jobs_requester" ON "tenant_provisioning_jobs"("requested_by_platform_user_id");

-- CreateIndex
CREATE UNIQUE INDEX "uq_tenant_provisioning_idempotency" ON "tenant_provisioning_jobs"("tenant_id", "idempotency_key");

-- CreateIndex
CREATE INDEX "ix_tenant_provisioning_steps_status" ON "tenant_provisioning_steps"("status");

-- CreateIndex
CREATE UNIQUE INDEX "uq_provisioning_job_step" ON "tenant_provisioning_steps"("provisioning_job_id", "step_key");

-- CreateIndex
CREATE INDEX "ix_provisioning_step_attempts_status_started" ON "tenant_provisioning_step_attempts"("status", "started_at");

-- CreateIndex
CREATE UNIQUE INDEX "uq_provisioning_step_attempt" ON "tenant_provisioning_step_attempts"("provisioning_step_id", "attempt_number");

-- CreateIndex
CREATE INDEX "ix_tenant_migration_runs_tenant_status" ON "tenant_migration_runs"("tenant_id", "status");

-- CreateIndex
CREATE INDEX "ix_tenant_migration_runs_initiator" ON "tenant_migration_runs"("initiated_by_platform_user_id");

-- CreateIndex
CREATE UNIQUE INDEX "uq_placement_migration_version" ON "tenant_migration_runs"("placement_id", "migration_version");

-- CreateIndex
CREATE INDEX "ix_tenant_migration_attempts_status_started" ON "tenant_migration_attempts"("status", "started_at");

-- CreateIndex
CREATE UNIQUE INDEX "uq_migration_attempt_number" ON "tenant_migration_attempts"("migration_run_id", "attempt_number");

-- CreateIndex
CREATE UNIQUE INDEX "uq_platform_roles_code" ON "platform_roles"("code");

-- CreateIndex
CREATE UNIQUE INDEX "uq_platform_permissions_code" ON "platform_permissions"("code");

-- CreateIndex
CREATE INDEX "ix_platform_user_roles_role" ON "platform_user_roles"("platform_role_id");

-- CreateIndex
CREATE INDEX "ix_platform_user_roles_assigner" ON "platform_user_roles"("assigned_by");

-- CreateIndex
CREATE INDEX "ix_platform_role_permissions_permission" ON "platform_role_permissions"("platform_permission_id");

-- CreateIndex
CREATE INDEX "ix_platform_audit_logs_actor_created" ON "platform_audit_logs"("actor_platform_user_id", "created_at");

-- CreateIndex
CREATE INDEX "ix_platform_audit_logs_tenant_created" ON "platform_audit_logs"("tenant_id", "created_at");

-- CreateIndex
CREATE INDEX "ix_platform_audit_logs_action_created" ON "platform_audit_logs"("action", "created_at");

-- CreateIndex
CREATE INDEX "ix_platform_audit_logs_created_at" ON "platform_audit_logs"("created_at");

-- AddForeignKey
ALTER TABLE "tenant_memberships" ADD CONSTRAINT "tenant_memberships_tenant_id_fkey" FOREIGN KEY ("tenant_id") REFERENCES "tenants"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "tenant_memberships" ADD CONSTRAINT "tenant_memberships_platform_user_id_fkey" FOREIGN KEY ("platform_user_id") REFERENCES "platform_users"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "tenant_invitations" ADD CONSTRAINT "tenant_invitations_tenant_id_fkey" FOREIGN KEY ("tenant_id") REFERENCES "tenants"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "tenant_invitations" ADD CONSTRAINT "tenant_invitations_invited_by_platform_user_id_fkey" FOREIGN KEY ("invited_by_platform_user_id") REFERENCES "platform_users"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "tenant_roles" ADD CONSTRAINT "tenant_roles_tenant_id_fkey" FOREIGN KEY ("tenant_id") REFERENCES "tenants"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "tenant_permissions" ADD CONSTRAINT "tenant_permissions_tenant_id_fkey" FOREIGN KEY ("tenant_id") REFERENCES "tenants"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "tenant_membership_roles" ADD CONSTRAINT "tenant_membership_roles_membership_id_tenant_id_fkey" FOREIGN KEY ("membership_id", "tenant_id") REFERENCES "tenant_memberships"("id", "tenant_id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "tenant_membership_roles" ADD CONSTRAINT "tenant_membership_roles_role_id_tenant_id_fkey" FOREIGN KEY ("role_id", "tenant_id") REFERENCES "tenant_roles"("id", "tenant_id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "tenant_membership_roles" ADD CONSTRAINT "tenant_membership_roles_assigned_by_platform_user_id_fkey" FOREIGN KEY ("assigned_by_platform_user_id") REFERENCES "platform_users"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "tenant_role_permissions" ADD CONSTRAINT "tenant_role_permissions_role_id_tenant_id_fkey" FOREIGN KEY ("role_id", "tenant_id") REFERENCES "tenant_roles"("id", "tenant_id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "tenant_role_permissions" ADD CONSTRAINT "tenant_role_permissions_permission_id_tenant_id_fkey" FOREIGN KEY ("permission_id", "tenant_id") REFERENCES "tenant_permissions"("id", "tenant_id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "tenant_domains" ADD CONSTRAINT "tenant_domains_tenant_id_fkey" FOREIGN KEY ("tenant_id") REFERENCES "tenants"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "tenant_database_placements" ADD CONSTRAINT "tenant_database_placements_tenant_id_fkey" FOREIGN KEY ("tenant_id") REFERENCES "tenants"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "tenant_database_placements" ADD CONSTRAINT "tenant_database_placements_database_cluster_id_fkey" FOREIGN KEY ("database_cluster_id") REFERENCES "database_clusters"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "tenant_provisioning_jobs" ADD CONSTRAINT "tenant_provisioning_jobs_tenant_id_fkey" FOREIGN KEY ("tenant_id") REFERENCES "tenants"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "tenant_provisioning_jobs" ADD CONSTRAINT "tenant_provisioning_jobs_requested_by_platform_user_id_fkey" FOREIGN KEY ("requested_by_platform_user_id") REFERENCES "platform_users"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "tenant_provisioning_steps" ADD CONSTRAINT "tenant_provisioning_steps_provisioning_job_id_fkey" FOREIGN KEY ("provisioning_job_id") REFERENCES "tenant_provisioning_jobs"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "tenant_provisioning_step_attempts" ADD CONSTRAINT "tenant_provisioning_step_attempts_provisioning_step_id_fkey" FOREIGN KEY ("provisioning_step_id") REFERENCES "tenant_provisioning_steps"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "tenant_migration_runs" ADD CONSTRAINT "tenant_migration_runs_tenant_id_fkey" FOREIGN KEY ("tenant_id") REFERENCES "tenants"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "tenant_migration_runs" ADD CONSTRAINT "tenant_migration_runs_placement_id_tenant_id_fkey" FOREIGN KEY ("placement_id", "tenant_id") REFERENCES "tenant_database_placements"("id", "tenant_id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "tenant_migration_runs" ADD CONSTRAINT "tenant_migration_runs_initiated_by_platform_user_id_fkey" FOREIGN KEY ("initiated_by_platform_user_id") REFERENCES "platform_users"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "tenant_migration_attempts" ADD CONSTRAINT "tenant_migration_attempts_migration_run_id_fkey" FOREIGN KEY ("migration_run_id") REFERENCES "tenant_migration_runs"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "platform_user_roles" ADD CONSTRAINT "platform_user_roles_platform_user_id_fkey" FOREIGN KEY ("platform_user_id") REFERENCES "platform_users"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "platform_user_roles" ADD CONSTRAINT "platform_user_roles_platform_role_id_fkey" FOREIGN KEY ("platform_role_id") REFERENCES "platform_roles"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "platform_user_roles" ADD CONSTRAINT "platform_user_roles_assigned_by_fkey" FOREIGN KEY ("assigned_by") REFERENCES "platform_users"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "platform_role_permissions" ADD CONSTRAINT "platform_role_permissions_platform_role_id_fkey" FOREIGN KEY ("platform_role_id") REFERENCES "platform_roles"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "platform_role_permissions" ADD CONSTRAINT "platform_role_permissions_platform_permission_id_fkey" FOREIGN KEY ("platform_permission_id") REFERENCES "platform_permissions"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "platform_audit_logs" ADD CONSTRAINT "platform_audit_logs_actor_platform_user_id_fkey" FOREIGN KEY ("actor_platform_user_id") REFERENCES "platform_users"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "platform_audit_logs" ADD CONSTRAINT "platform_audit_logs_tenant_id_fkey" FOREIGN KEY ("tenant_id") REFERENCES "tenants"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
