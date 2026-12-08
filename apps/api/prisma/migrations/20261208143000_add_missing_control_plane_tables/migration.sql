-- CreateTable
CREATE TABLE "app"."platform_outbox_events" (
    "id" UUID NOT NULL,
    "tenant_id" UUID,
    "event_type" VARCHAR(150) NOT NULL,
    "event_version" INTEGER NOT NULL DEFAULT 1,
    "aggregate_type" VARCHAR(100) NOT NULL,
    "aggregate_id" VARCHAR(255) NOT NULL,
    "idempotency_key" VARCHAR(255),
    "payload" JSONB NOT NULL,
    "headers" JSONB,
    "status" VARCHAR(30) NOT NULL DEFAULT 'PENDING',
    "attempts" INTEGER NOT NULL DEFAULT 0,
    "max_attempts" INTEGER NOT NULL DEFAULT 10,
    "available_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "locked_at" TIMESTAMPTZ(6),
    "locked_by" VARCHAR(150),
    "published_at" TIMESTAMPTZ(6),
    "last_error" TEXT,
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "platform_outbox_events_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "app"."tenant_schema_versions" (
    "id" UUID NOT NULL,
    "tenant_id" UUID NOT NULL,
    "placement_id" UUID NOT NULL,
    "component" VARCHAR(30) NOT NULL,
    "schema_name" VARCHAR(100) NOT NULL,
    "version" VARCHAR(150) NOT NULL,
    "checksum" VARCHAR(255) NOT NULL,
    "status" VARCHAR(30) NOT NULL DEFAULT 'CURRENT',
    "applied_at" TIMESTAMPTZ(6) NOT NULL,
    "verified_at" TIMESTAMPTZ(6),
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(6) NOT NULL,

    CONSTRAINT "tenant_schema_versions_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "app"."tenant_resource_usage" (
    "id" UUID NOT NULL,
    "tenant_id" UUID NOT NULL,
    "placement_id" UUID NOT NULL,
    "metric_key" VARCHAR(120) NOT NULL,
    "dimension_key" VARCHAR(150) NOT NULL DEFAULT 'default',
    "value" DECIMAL(20,6) NOT NULL,
    "unit" VARCHAR(40) NOT NULL,
    "period_start" TIMESTAMPTZ(6) NOT NULL,
    "period_end" TIMESTAMPTZ(6) NOT NULL,
    "measured_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "source" VARCHAR(80) NOT NULL DEFAULT 'SYSTEM',
    "dimensions" JSONB,
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "tenant_resource_usage_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "app"."tenant_health_checks" (
    "id" UUID NOT NULL,
    "tenant_id" UUID NOT NULL,
    "placement_id" UUID NOT NULL,
    "component" VARCHAR(80) NOT NULL,
    "check_type" VARCHAR(100) NOT NULL,
    "status" VARCHAR(30) NOT NULL,
    "checked_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "duration_ms" INTEGER,
    "details" JSONB,
    "error_code" VARCHAR(100),
    "error_message" TEXT,
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "tenant_health_checks_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "ix_platform_outbox_dispatch" ON "app"."platform_outbox_events"("status", "available_at", "created_at");

-- CreateIndex
CREATE INDEX "ix_platform_outbox_aggregate" ON "app"."platform_outbox_events"("aggregate_type", "aggregate_id", "created_at");

-- CreateIndex
CREATE INDEX "ix_platform_outbox_tenant_created" ON "app"."platform_outbox_events"("tenant_id", "created_at");

-- CreateIndex
CREATE INDEX "ix_platform_outbox_type_created" ON "app"."platform_outbox_events"("event_type", "created_at");

-- CreateIndex
CREATE UNIQUE INDEX "uq_platform_outbox_idempotency_key" ON "app"."platform_outbox_events"("idempotency_key");

-- CreateIndex
CREATE INDEX "ix_tenant_schema_versions_tenant_component" ON "app"."tenant_schema_versions"("tenant_id", "component");

-- CreateIndex
CREATE INDEX "ix_tenant_schema_versions_status_updated" ON "app"."tenant_schema_versions"("status", "updated_at");

-- CreateIndex
CREATE UNIQUE INDEX "uq_tenant_schema_version_placement_component" ON "app"."tenant_schema_versions"("placement_id", "component");

-- CreateIndex
CREATE INDEX "ix_tenant_resource_usage_tenant_metric_period" ON "app"."tenant_resource_usage"("tenant_id", "metric_key", "period_start");

-- CreateIndex
CREATE INDEX "ix_tenant_resource_usage_placement_period" ON "app"."tenant_resource_usage"("placement_id", "period_start");

-- CreateIndex
CREATE INDEX "ix_tenant_resource_usage_measured_at" ON "app"."tenant_resource_usage"("measured_at");

-- CreateIndex
CREATE UNIQUE INDEX "uq_tenant_usage_placement_metric_dimension_period" ON "app"."tenant_resource_usage"("placement_id", "metric_key", "dimension_key", "period_start");

-- CreateIndex
CREATE INDEX "ix_tenant_health_checks_tenant_checked" ON "app"."tenant_health_checks"("tenant_id", "checked_at");

-- CreateIndex
CREATE INDEX "ix_tenant_health_checks_placement_checked" ON "app"."tenant_health_checks"("placement_id", "checked_at");

-- CreateIndex
CREATE INDEX "ix_tenant_health_checks_component_status_checked" ON "app"."tenant_health_checks"("component", "status", "checked_at");

-- AddForeignKey
ALTER TABLE "app"."platform_outbox_events" ADD CONSTRAINT "platform_outbox_events_tenant_id_fkey" FOREIGN KEY ("tenant_id") REFERENCES "app"."tenants"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "app"."tenant_schema_versions" ADD CONSTRAINT "tenant_schema_versions_tenant_id_fkey" FOREIGN KEY ("tenant_id") REFERENCES "app"."tenants"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "app"."tenant_schema_versions" ADD CONSTRAINT "tenant_schema_versions_placement_id_tenant_id_fkey" FOREIGN KEY ("placement_id", "tenant_id") REFERENCES "app"."tenant_database_placements"("id", "tenant_id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "app"."tenant_resource_usage" ADD CONSTRAINT "tenant_resource_usage_tenant_id_fkey" FOREIGN KEY ("tenant_id") REFERENCES "app"."tenants"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "app"."tenant_resource_usage" ADD CONSTRAINT "tenant_resource_usage_placement_id_tenant_id_fkey" FOREIGN KEY ("placement_id", "tenant_id") REFERENCES "app"."tenant_database_placements"("id", "tenant_id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "app"."tenant_health_checks" ADD CONSTRAINT "tenant_health_checks_tenant_id_fkey" FOREIGN KEY ("tenant_id") REFERENCES "app"."tenants"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "app"."tenant_health_checks" ADD CONSTRAINT "tenant_health_checks_placement_id_tenant_id_fkey" FOREIGN KEY ("placement_id", "tenant_id") REFERENCES "app"."tenant_database_placements"("id", "tenant_id") ON DELETE RESTRICT ON UPDATE CASCADE;
