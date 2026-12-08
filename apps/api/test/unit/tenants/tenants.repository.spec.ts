import { ConflictException } from '@nestjs/common';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { PrismaService } from '../../../src/database/prisma.service.js';
import { INITIAL_PROVISIONING_STEPS } from '../../../src/modules/tenants/interfaces/tenant-provisioning.interface.js';
import type { TenantPageQuery } from '../../../src/modules/tenants/interfaces/tenant.interface.js';
import { TenantsRepository } from '../../../src/modules/tenants/repositories/tenants.repository.js';

const tenantRecord = {
  id: 'tenant-id',
  name: 'Example Tenant',
  slug: 'example-tenant',
  status: 'PROVISIONING',
  defaultTimezone: 'UTC',
  defaultLocale: 'en',
  createdAt: new Date('2026-01-01T00:00:00.000Z'),
  updatedAt: new Date('2026-01-01T00:00:00.000Z'),
  activatedAt: null,
  suspendedAt: null,
};

const cluster = {
  id: 'cluster-id',
  name: 'development-cluster',
  environment: 'development',
  provider: 'postgres',
  region: 'local',
};

function createRepositoryFixture() {
  const transaction = {
    $queryRaw: vi.fn().mockResolvedValue([]),
    tenant: {
      findUnique: vi.fn().mockResolvedValue(null),
      create: vi.fn().mockResolvedValue(tenantRecord),
      update: vi.fn().mockResolvedValue(tenantRecord),
    },
    tenantProvisioningJob: {
      create: vi.fn().mockResolvedValue({
        id: 'job-id',
        tenantId: tenantRecord.id,
        operation: 'INITIAL_PROVISIONING',
        status: 'PENDING',
        createdAt: new Date('2026-01-01T00:00:00.000Z'),
      }),
      findFirst: vi.fn(),
      findUnique: vi.fn(),
    },
    tenantProvisioningStep: {
      createMany: vi.fn().mockResolvedValue({ count: 0 }),
    },
    platformOutboxEvent: { create: vi.fn().mockResolvedValue({}) },
    platformAuditLog: { create: vi.fn().mockResolvedValue({}) },
  };
  const prisma = {
    $transaction: vi.fn(
      (callback: (value: typeof transaction) => Promise<unknown>) =>
        callback(transaction),
    ),
  } as unknown as PrismaService;
  const strategy = {
    selectCluster: vi.fn().mockResolvedValue(cluster),
  };

  return {
    repository: new TenantsRepository(prisma),
    transaction,
    prisma,
    strategy,
  };
}

describe('TenantsRepository provisioning transactions', () => {
  const context = {
    actorPlatformUserId: 'admin-id',
    sourceIp: '127.0.0.1',
    correlationId: 'request-1',
  };

  beforeEach(() => {
    vi.clearAllMocks();
  });

  it('creates tenant, queued steps, audit record, and outbox event atomically', async () => {
    const { repository, transaction, strategy, prisma } =
      createRepositoryFixture();

    const result = await repository.createWithProvisioning(
      {
        name: tenantRecord.name,
        slug: tenantRecord.slug,
        defaultTimezone: 'UTC',
        defaultLocale: 'en',
        domain: 'example.com',
      },
      context,
      strategy,
      'development',
    );

    expect(prisma.$transaction.mock.calls).toHaveLength(1);
    expect(transaction.tenant.create).toHaveBeenCalledWith(
      expect.objectContaining({
        data: expect.objectContaining({
          status: 'PROVISIONING',
          domains: {
            create: { domain: 'example.com', isPrimary: true },
          },
        }),
      }),
    );
    expect(
      transaction.tenantProvisioningStep.createMany.mock.lastCall?.[0],
    ).toEqual({
      data: INITIAL_PROVISIONING_STEPS.map((stepKey) => ({
        provisioningJobId: 'job-id',
        stepKey,
        status: 'PENDING',
        inputMetadata: { databaseClusterId: cluster.id },
      })),
    });
    expect(transaction.platformOutboxEvent.create).toHaveBeenCalledWith(
      expect.objectContaining({
        data: expect.objectContaining({
          eventType: 'tenant.provisioning.requested',
          idempotencyKey: 'tenant-provisioning:job-id',
          payload: expect.objectContaining({
            eventVersion: 1,
            tenantId: tenantRecord.id,
            provisioningJobId: 'job-id',
            operation: 'INITIAL_PROVISIONING',
          }),
        }),
      }),
    );
    expect(transaction.platformAuditLog.create).toHaveBeenCalledOnce();
    expect(strategy.selectCluster).toHaveBeenCalledWith(
      transaction,
      'development',
    );
    expect(result.steps).toHaveLength(INITIAL_PROVISIONING_STEPS.length);
  });

  it('does not select a cluster or create records for a duplicate slug', async () => {
    const { repository, transaction, strategy } = createRepositoryFixture();
    transaction.tenant.findUnique.mockResolvedValue({ id: 'existing-id' });

    await expect(
      repository.createWithProvisioning(
        {
          name: tenantRecord.name,
          slug: tenantRecord.slug,
          defaultTimezone: 'UTC',
          defaultLocale: 'en',
        },
        context,
        strategy,
        'development',
      ),
    ).rejects.toThrow(ConflictException);

    expect(strategy.selectCluster).not.toHaveBeenCalled();
    expect(transaction.tenant.create).not.toHaveBeenCalled();
  });

  it('propagates an outbox failure so the transaction can roll back', async () => {
    const { repository, transaction, prisma, strategy } =
      createRepositoryFixture();
    transaction.platformOutboxEvent.create.mockRejectedValue(
      new Error('outbox unavailable'),
    );

    await expect(
      repository.createWithProvisioning(
        {
          name: tenantRecord.name,
          slug: tenantRecord.slug,
          defaultTimezone: 'UTC',
          defaultLocale: 'en',
        },
        context,
        strategy,
        'development',
      ),
    ).rejects.toThrow('outbox unavailable');

    expect(prisma.$transaction.mock.calls).toHaveLength(1);
  });

  it('retries only failed and not-yet-run provisioning steps', async () => {
    const { repository, transaction } = createRepositoryFixture();
    transaction.tenant.findUnique.mockResolvedValue({
      id: tenantRecord.id,
      status: 'FAILED',
    });
    transaction.tenantProvisioningJob.findFirst.mockResolvedValue({
      id: 'failed-job',
      steps: [
        {
          id: 'done-step',
          stepKey: 'CREATE_DATABASE',
          status: 'SUCCEEDED',
          inputMetadata: { databaseClusterId: cluster.id },
        },
        {
          id: 'failed-step',
          stepKey: 'CREATE_DATABASE_ROLES',
          status: 'FAILED',
          inputMetadata: { databaseClusterId: cluster.id },
        },
        {
          id: 'pending-step',
          stepKey: 'INITIALIZE_BUSINESS_SCHEMA',
          status: 'PENDING',
          inputMetadata: { databaseClusterId: cluster.id },
        },
      ],
    });
    transaction.tenantProvisioningJob.findUnique.mockResolvedValue(null);
    transaction.tenantProvisioningJob.create.mockResolvedValue({
      id: 'retry-job',
      tenantId: tenantRecord.id,
      operation: 'RETRY_FAILED_PROVISIONING',
      status: 'PENDING',
      createdAt: new Date('2026-01-02T00:00:00.000Z'),
    });

    const result = await repository.retryFailedProvisioning(
      tenantRecord.id,
      context,
    );

    expect(
      transaction.tenantProvisioningStep.createMany.mock.lastCall?.[0],
    ).toEqual({
      data: [
        expect.objectContaining({
          provisioningJobId: 'retry-job',
          stepKey: 'CREATE_DATABASE_ROLES',
          status: 'PENDING',
        }),
        expect.objectContaining({
          provisioningJobId: 'retry-job',
          stepKey: 'INITIALIZE_BUSINESS_SCHEMA',
          status: 'PENDING',
        }),
      ],
    });
    expect(transaction.tenant.update).toHaveBeenCalledWith({
      where: { id: tenantRecord.id },
      data: { status: 'PROVISIONING' },
    });
    expect(transaction.platformOutboxEvent.create).toHaveBeenCalledWith(
      expect.objectContaining({
        data: expect.objectContaining({
          idempotencyKey: 'tenant-provisioning:retry-job',
          payload: expect.objectContaining({
            operation: 'RETRY_FAILED_PROVISIONING',
          }),
        }),
      }),
    );
    expect(result.steps.map(({ stepKey }) => stepKey)).toEqual([
      'CREATE_DATABASE_ROLES',
      'INITIALIZE_BUSINESS_SCHEMA',
    ]);
  });

  it('applies pagination and filtering in the database query', async () => {
    const findMany = vi.fn().mockResolvedValue([]);
    const count = vi.fn().mockResolvedValue(0);
    const prisma = {
      tenant: { findMany, count },
      $transaction: vi.fn((operations: Promise<unknown>[]) =>
        Promise.all(operations),
      ),
    } as unknown as PrismaService;
    const repository = new TenantsRepository(prisma);
    const query: TenantPageQuery = {
      page: 3,
      limit: 10,
      search: 'support',
      status: 'ACTIVE',
      createdFrom: new Date('2026-01-01T00:00:00.000Z'),
      createdTo: new Date('2026-02-01T00:00:00.000Z'),
      sortBy: 'name',
      sortOrder: 'asc',
    };

    await expect(repository.findMany(query)).resolves.toMatchObject({
      data: [],
      meta: { page: 3, limit: 10, total: 0, totalPages: 0 },
    });
    const where = findMany.mock.calls[0]?.[0].where;
    expect(findMany).toHaveBeenCalledWith(
      expect.objectContaining({
        skip: 20,
        take: 10,
        orderBy: { name: 'asc' },
        where: expect.objectContaining({
          status: 'ACTIVE',
          createdAt: {
            gte: query.createdFrom,
            lte: query.createdTo,
          },
          OR: expect.any(Array),
        }),
      }),
    );
    expect(count).toHaveBeenCalledWith({ where });
  });

  it('rejects retry when no failed provisioning job exists', async () => {
    const { repository, transaction } = createRepositoryFixture();
    transaction.tenant.findUnique.mockResolvedValue({
      id: tenantRecord.id,
      status: 'FAILED',
    });
    transaction.tenantProvisioningJob.findFirst.mockResolvedValue(null);

    await expect(
      repository.retryFailedProvisioning(tenantRecord.id, context),
    ).rejects.toThrow(ConflictException);
    expect(transaction.tenantProvisioningJob.create).not.toHaveBeenCalled();
  });
});
