import {
  ConflictException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { randomUUID } from 'node:crypto';
import { Prisma } from '../../../generated/prisma/client.js';
import { PrismaService } from '../../../database/prisma.service.js';
import type {
  TenantPageQuery,
  TenantAuditContext,
} from '../interfaces/tenant.interface.js';
import {
  INITIAL_PROVISIONING_STEPS,
  type TenantPlacementStrategy,
} from '../interfaces/tenant-provisioning.interface.js';

const tenantSummarySelect = {
  id: true,
  name: true,
  slug: true,
  status: true,
  defaultTimezone: true,
  defaultLocale: true,
  createdAt: true,
  updatedAt: true,
  activatedAt: true,
  suspendedAt: true,
} satisfies Prisma.TenantSelect;

@Injectable()
export class TenantsRepository {
  constructor(private readonly prisma: PrismaService) {}

  async createWithProvisioning(
    input: {
      name: string;
      slug: string;
      defaultTimezone: string;
      defaultLocale: string;
      domain?: string;
    },
    context: TenantAuditContext,
    strategy: TenantPlacementStrategy,
    environment: string,
  ) {
    return this.prisma.$transaction(
      async (transaction) => {
        const duplicate = await transaction.tenant.findUnique({
          where: { slug: input.slug },
          select: { id: true },
        });
        if (duplicate) {
          throw new ConflictException(
            'A tenant with this slug already exists.',
          );
        }

        const cluster = await strategy.selectCluster(transaction, environment);
        const tenant = await transaction.tenant.create({
          data: {
            name: input.name,
            slug: input.slug,
            status: 'PROVISIONING',
            defaultTimezone: input.defaultTimezone,
            defaultLocale: input.defaultLocale,
            ...(input.domain
              ? {
                  domains: {
                    create: {
                      domain: input.domain,
                      isPrimary: true,
                    },
                  },
                }
              : {}),
          },
          select: tenantSummarySelect,
        });

        const provisioningJob = await transaction.tenantProvisioningJob.create({
          data: {
            tenantId: tenant.id,
            operation: 'INITIAL_PROVISIONING',
            status: 'PENDING',
            idempotencyKey: `initial:${tenant.id}`,
            requestedByPlatformUserId: context.actorPlatformUserId,
          },
          select: {
            id: true,
            tenantId: true,
            operation: true,
            status: true,
            createdAt: true,
          },
        });

        await transaction.tenantProvisioningStep.createMany({
          data: INITIAL_PROVISIONING_STEPS.map((stepKey) => ({
            provisioningJobId: provisioningJob.id,
            stepKey,
            status: 'PENDING',
            inputMetadata: { databaseClusterId: cluster.id },
          })),
        });

        const steps = INITIAL_PROVISIONING_STEPS.map((stepKey) => ({
          stepKey,
          status: 'PENDING',
        }));

        await createProvisioningOutboxEvent(
          transaction,
          tenant.id,
          provisioningJob.id,
          'INITIAL_PROVISIONING',
        );

        await transaction.platformAuditLog.create({
          data: {
            actorPlatformUserId: context.actorPlatformUserId,
            tenantId: tenant.id,
            action: 'TENANT_CREATED',
            resourceType: 'TENANT',
            resourceId: tenant.id,
            outcome: 'SUCCESS',
            sourceIp: context.sourceIp ?? null,
            correlationId: context.correlationId ?? null,
            metadata: {
              slug: tenant.slug,
              provisioningJobId: provisioningJob.id,
              databaseClusterId: cluster.id,
            },
          },
        });

        return { tenant, provisioningJob, steps, targetCluster: cluster };
      },
      { maxWait: 10_000, timeout: 30_000 },
    );
  }

  async findMany(query: TenantPageQuery) {
    const where: Prisma.TenantWhereInput = {};

    if (query.status) {
      where.status = query.status;
    }

    if (query.search) {
      where.OR = [
        { name: { contains: query.search, mode: 'insensitive' } },
        { slug: { contains: query.search, mode: 'insensitive' } },
      ];
    }

    if (query.createdFrom || query.createdTo) {
      where.createdAt = {
        ...(query.createdFrom ? { gte: query.createdFrom } : {}),
        ...(query.createdTo ? { lte: query.createdTo } : {}),
      };
    }

    const [data, total] = await this.prisma.$transaction([
      this.prisma.tenant.findMany({
        where,
        skip: (query.page - 1) * query.limit,
        take: query.limit,
        orderBy: { [query.sortBy]: query.sortOrder },
        select: tenantSummarySelect,
      }),
      this.prisma.tenant.count({ where }),
    ]);

    return {
      data,
      meta: {
        page: query.page,
        limit: query.limit,
        total,
        totalPages: Math.ceil(total / query.limit),
      },
    };
  }

  findById(id: string) {
    return this.prisma.tenant.findUnique({
      where: { id },
      select: {
        ...tenantSummarySelect,
        deletedAt: true,
        domains: {
          select: {
            id: true,
            domain: true,
            isPrimary: true,
            verificationStatus: true,
            verifiedAt: true,
            createdAt: true,
          },
          orderBy: { createdAt: 'asc' },
        },
        placements: {
          where: { isCurrent: true },
          select: {
            id: true,
            databaseName: true,
            status: true,
            isCurrent: true,
            placementVersion: true,
            createdAt: true,
            cluster: {
              select: {
                id: true,
                name: true,
                environment: true,
                provider: true,
                region: true,
              },
            },
          },
        },
        provisioningJobs: {
          orderBy: { createdAt: 'desc' },
          take: 1,
          select: {
            id: true,
            operation: true,
            status: true,
            attemptCount: true,
            createdAt: true,
            startedAt: true,
            completedAt: true,
            steps: {
              select: {
                stepKey: true,
                status: true,
                createdAt: true,
                updatedAt: true,
              },
              orderBy: { createdAt: 'asc' },
            },
          },
        },
      },
    });
  }

  async findProvisioning(id: string) {
    const tenant = await this.prisma.tenant.findUnique({
      where: { id },
      select: { id: true },
    });
    if (!tenant) {
      return null;
    }

    return this.prisma.tenantProvisioningJob.findMany({
      where: { tenantId: id },
      orderBy: { createdAt: 'desc' },
      take: 20,
      select: {
        id: true,
        operation: true,
        status: true,
        attemptCount: true,
        createdAt: true,
        startedAt: true,
        completedAt: true,
        steps: {
          select: {
            id: true,
            stepKey: true,
            status: true,
            createdAt: true,
            updatedAt: true,
            attempts: {
              select: {
                attemptNumber: true,
                status: true,
                startedAt: true,
                completedAt: true,
              },
              orderBy: { attemptNumber: 'desc' },
            },
          },
          orderBy: { createdAt: 'asc' },
        },
      },
    });
  }

  async findDatabaseInformation(id: string) {
    const tenant = await this.prisma.tenant.findUnique({
      where: { id },
      select: {
        id: true,
        placements: {
          where: { isCurrent: true },
          select: {
            id: true,
            databaseName: true,
            status: true,
            isCurrent: true,
            placementVersion: true,
            createdAt: true,
            cluster: {
              select: {
                id: true,
                name: true,
                environment: true,
                provider: true,
                region: true,
              },
            },
          },
          orderBy: { createdAt: 'desc' },
        },
        provisioningJobs: {
          orderBy: { createdAt: 'desc' },
          take: 20,
          select: {
            steps: {
              where: { stepKey: 'CREATE_DATABASE' },
              select: { inputMetadata: true },
            },
          },
        },
      },
    });

    if (!tenant) {
      return null;
    }

    const metadata =
      tenant.provisioningJobs
        .flatMap(({ steps }) => steps)
        .find((step) => step.inputMetadata !== null)?.inputMetadata ?? null;
    const targetClusterId = getJsonString(metadata, 'databaseClusterId');
    const targetCluster = targetClusterId
      ? await this.prisma.databaseCluster.findUnique({
          where: { id: targetClusterId },
          select: {
            id: true,
            name: true,
            environment: true,
            provider: true,
            region: true,
          },
        })
      : null;

    return {
      placements: tenant.placements,
      targetCluster,
    };
  }

  async findHealthInformation(id: string) {
    const tenant = await this.prisma.tenant.findUnique({
      where: { id },
      select: { id: true },
    });
    if (!tenant) {
      return null;
    }

    return this.prisma.tenantHealthCheck.findMany({
      where: { tenantId: id },
      orderBy: { checkedAt: 'desc' },
      take: 100,
      select: {
        id: true,
        placementId: true,
        component: true,
        checkType: true,
        status: true,
        checkedAt: true,
        durationMs: true,
        errorCode: true,
      },
    });
  }

  update(id: string, data: Prisma.TenantUpdateInput) {
    return this.prisma.tenant.update({
      where: { id },
      data,
      select: tenantSummarySelect,
    });
  }

  async updateStatusIfCurrent(
    id: string,
    currentStatus: string,
    nextStatus: string,
    context: TenantAuditContext,
  ) {
    return this.prisma.$transaction(async (transaction) => {
      const lifecycleDates: Prisma.TenantUpdateManyMutationInput = {};
      if (nextStatus === 'SUSPENDED') {
        lifecycleDates.suspendedAt = new Date();
      } else if (nextStatus === 'ACTIVE') {
        lifecycleDates.suspendedAt = null;
      }

      const result = await transaction.tenant.updateMany({
        where: { id, status: currentStatus },
        data: { status: nextStatus, ...lifecycleDates },
      });

      if (result.count === 0) {
        return null;
      }

      const tenant = await transaction.tenant.findUnique({
        where: { id },
        select: tenantSummarySelect,
      });
      if (!tenant) {
        throw new NotFoundException('Tenant not found.');
      }

      await transaction.platformAuditLog.create({
        data: {
          actorPlatformUserId: context.actorPlatformUserId,
          tenantId: id,
          action: 'TENANT_STATUS_CHANGED',
          resourceType: 'TENANT',
          resourceId: id,
          outcome: 'SUCCESS',
          sourceIp: context.sourceIp ?? null,
          correlationId: context.correlationId ?? null,
          metadata: { from: currentStatus, to: nextStatus },
        },
      });

      return tenant;
    });
  }

  async retryFailedProvisioning(tenantId: string, context: TenantAuditContext) {
    return this.prisma.$transaction(
      async (transaction) => {
        await transaction.$queryRaw<Array<{ id: string }>>`
          SELECT "id"
          FROM "app"."tenants"
          WHERE "id" = ${tenantId}::uuid
          FOR UPDATE
        `;

        const tenant = await transaction.tenant.findUnique({
          where: { id: tenantId },
          select: { id: true, status: true },
        });
        if (!tenant) {
          throw new NotFoundException('Tenant not found.');
        }

        const failedJob = await transaction.tenantProvisioningJob.findFirst({
          where: { tenantId, status: 'FAILED' },
          orderBy: { createdAt: 'desc' },
          select: {
            id: true,
            steps: {
              select: {
                id: true,
                stepKey: true,
                status: true,
                inputMetadata: true,
              },
            },
          },
        });
        if (!failedJob) {
          throw new ConflictException(
            'There is no failed provisioning job to retry.',
          );
        }

        const idempotencyKey = `retry:${failedJob.id}`;
        const existingRetry =
          await transaction.tenantProvisioningJob.findUnique({
            where: {
              tenantId_idempotencyKey: { tenantId, idempotencyKey },
            },
            include: {
              steps: {
                select: {
                  stepKey: true,
                  status: true,
                },
              },
            },
          });
        if (existingRetry) {
          return {
            provisioningJob: existingRetry,
            retryOfJobId: failedJob.id,
            steps: existingRetry.steps,
          };
        }

        if (tenant.status !== 'FAILED') {
          throw new ConflictException(
            'Tenant provisioning can only be retried from FAILED status.',
          );
        }

        const retryableSteps = failedJob.steps.filter(
          (step) => step.status === 'FAILED' || step.status === 'PENDING',
        );
        if (retryableSteps.length === 0) {
          throw new ConflictException(
            'The failed provisioning job has no failed or pending steps to retry.',
          );
        }

        const provisioningJob = await transaction.tenantProvisioningJob.create({
          data: {
            tenantId,
            operation: 'RETRY_FAILED_PROVISIONING',
            status: 'PENDING',
            idempotencyKey,
            requestedByPlatformUserId: context.actorPlatformUserId,
          },
          select: {
            id: true,
            tenantId: true,
            operation: true,
            status: true,
            createdAt: true,
          },
        });

        const steps = retryableSteps.map((step) => ({
          stepKey: step.stepKey,
          status: 'PENDING',
        }));
        await transaction.tenantProvisioningStep.createMany({
          data: retryableSteps.map((step) => ({
            provisioningJobId: provisioningJob.id,
            stepKey: step.stepKey,
            status: 'PENDING',
            inputMetadata: {
              ...getJsonObject(step.inputMetadata),
              retryOfJobId: failedJob.id,
              retryOfStepId: step.id,
            },
          })),
        });

        await transaction.tenant.update({
          where: { id: tenantId },
          data: { status: 'PROVISIONING' },
        });

        await createProvisioningOutboxEvent(
          transaction,
          tenantId,
          provisioningJob.id,
          'RETRY_FAILED_PROVISIONING',
        );

        await transaction.platformAuditLog.create({
          data: {
            actorPlatformUserId: context.actorPlatformUserId,
            tenantId,
            action: 'TENANT_PROVISIONING_RETRIED',
            resourceType: 'TENANT_PROVISIONING_JOB',
            resourceId: provisioningJob.id,
            outcome: 'SUCCESS',
            sourceIp: context.sourceIp ?? null,
            correlationId: context.correlationId ?? null,
            metadata: {
              retryOfJobId: failedJob.id,
              retriedSteps: retryableSteps.map((step) => step.stepKey),
            },
          },
        });

        return { provisioningJob, retryOfJobId: failedJob.id, steps };
      },
      { maxWait: 10_000, timeout: 30_000 },
    );
  }
}

async function createProvisioningOutboxEvent(
  transaction: Prisma.TransactionClient,
  tenantId: string,
  provisioningJobId: string,
  operation: string,
) {
  const eventId = randomUUID();

  await transaction.platformOutboxEvent.create({
    data: {
      id: eventId,
      tenantId,
      eventType: 'tenant.provisioning.requested',
      eventVersion: 1,
      aggregateType: 'Tenant',
      aggregateId: tenantId,
      idempotencyKey: `tenant-provisioning:${provisioningJobId}`,
      payload: {
        eventId,
        eventVersion: 1,
        tenantId,
        provisioningJobId,
        operation,
      },
    },
  });
}

function getJsonString(
  value: Prisma.JsonValue | null,
  key: string,
): string | null {
  if (value === null || typeof value !== 'object' || Array.isArray(value)) {
    return null;
  }

  const property = value[key];
  return typeof property === 'string' ? property : null;
}

function getJsonObject(value: Prisma.JsonValue | null): Record<string, string> {
  if (value === null || typeof value !== 'object' || Array.isArray(value)) {
    return {};
  }

  const databaseClusterId = getJsonString(value, 'databaseClusterId');
  return databaseClusterId ? { databaseClusterId } : {};
}
