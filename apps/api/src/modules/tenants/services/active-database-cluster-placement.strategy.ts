import { Injectable, ServiceUnavailableException } from '@nestjs/common';
import type { Prisma } from '../../../generated/prisma/client.js';
import type {
  DatabaseClusterSelection,
  TenantPlacementStrategy,
} from '../interfaces/tenant-provisioning.interface.js';

interface ClusterCapacityRow extends DatabaseClusterSelection {
  connectionBudget: number;
  reservedConnections: bigint;
}

@Injectable()
export class ActiveDatabaseClusterPlacementStrategy implements TenantPlacementStrategy {
  async selectCluster(
    transaction: Prisma.TransactionClient,
    environment: string,
  ): Promise<DatabaseClusterSelection> {
    await transaction.$queryRaw<Array<{ id: string }>>`
      SELECT "id"
      FROM "app"."database_clusters"
      WHERE "environment" = ${environment}
        AND "status" = 'ACTIVE'
      ORDER BY "id"
      FOR UPDATE
    `;

    const candidates = await transaction.$queryRaw<ClusterCapacityRow[]>`
      SELECT
        cluster."id",
        cluster."name",
        cluster."environment",
        cluster."provider",
        cluster."region",
        cluster."connection_budget" AS "connectionBudget",
        (
          SELECT COUNT(*)
          FROM "app"."tenant_database_placements" placement
          WHERE placement."database_cluster_id" = cluster."id"
            AND placement."is_current" = true
            AND placement."status" <> 'DEPROVISIONED'
        ) + (
          SELECT COUNT(*)
          FROM "app"."tenant_provisioning_steps" step
          JOIN "app"."tenant_provisioning_jobs" job
            ON job."id" = step."provisioning_job_id"
          WHERE step."step_key" = 'CREATE_DATABASE'
            AND (
              (
                step."status" IN ('PENDING', 'RUNNING')
                AND job."status" IN ('PENDING', 'RUNNING')
              )
              OR step."status" = 'SUCCEEDED'
            )
            AND step."input_metadata" ->> 'databaseClusterId' = cluster."id"::text
            AND NOT EXISTS (
              SELECT 1
              FROM "app"."tenant_database_placements" existing_placement
              WHERE existing_placement."tenant_id" = job."tenant_id"
                AND existing_placement."database_cluster_id" = cluster."id"
                AND existing_placement."is_current" = true
                AND existing_placement."status" <> 'DEPROVISIONED'
            )
        ) AS "reservedConnections"
      FROM "app"."database_clusters" cluster
      WHERE cluster."environment" = ${environment}
        AND cluster."status" = 'ACTIVE'
      ORDER BY "reservedConnections", cluster."created_at", cluster."id"
    `;

    const available = candidates
      .filter(
        (candidate) =>
          Number(candidate.reservedConnections) < candidate.connectionBudget,
      )
      .sort(
        (left, right) =>
          Number(left.reservedConnections) -
            Number(right.reservedConnections) ||
          left.name.localeCompare(right.name),
      )[0];

    if (!available) {
      throw new ServiceUnavailableException(
        'No active database cluster has capacity for this environment.',
      );
    }

    return {
      id: available.id,
      name: available.name,
      environment: available.environment,
      provider: available.provider,
      region: available.region,
    };
  }
}
