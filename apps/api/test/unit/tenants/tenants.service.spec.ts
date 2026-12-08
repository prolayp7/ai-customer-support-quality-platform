import {
  BadRequestException,
  ConflictException,
  NotFoundException,
} from '@nestjs/common';
import { describe, expect, it, vi } from 'vitest';
import { TenantsRepository } from '../../../src/modules/tenants/repositories/tenants.repository.js';
import { TenantProvisioningService } from '../../../src/modules/tenants/services/tenant-provisioning.service.js';
import { TenantQueryService } from '../../../src/modules/tenants/services/tenant-query.service.js';
import { TenantsService } from '../../../src/modules/tenants/services/tenants.service.js';
import { TenantStatus } from '../../../src/modules/tenants/enums/tenant-status.enum.js';

const activeTenant = {
  id: 'tenant-id',
  name: 'Example Tenant',
  slug: 'example-tenant',
  status: TenantStatus.ACTIVE,
};

describe('TenantsService', () => {
  it('updates validated tenant fields through the repository', async () => {
    const repository = {
      update: vi.fn().mockResolvedValue(activeTenant),
    };
    const service = new TenantsService(
      repository as unknown as TenantsRepository,
      {} as TenantProvisioningService,
    );

    await expect(
      service.update('tenant-id', { name: 'Updated tenant' }),
    ).resolves.toEqual(activeTenant);
    expect(repository.update).toHaveBeenCalledWith('tenant-id', {
      name: 'Updated tenant',
    });
  });

  it('rejects empty updates and reports unknown tenants', async () => {
    const repository = {
      update: vi.fn(),
      findById: vi.fn().mockResolvedValue(null),
    };
    const service = new TenantsService(
      repository as unknown as TenantsRepository,
      {} as TenantProvisioningService,
    );

    await expect(service.update('tenant-id', {})).rejects.toThrow(
      BadRequestException,
    );
    await expect(service.get('tenant-id')).rejects.toThrow(NotFoundException);
  });

  it('allows suspension and records the guarded transition', async () => {
    const repository = {
      findById: vi.fn().mockResolvedValue(activeTenant),
      updateStatusIfCurrent: vi.fn().mockResolvedValue({
        ...activeTenant,
        status: TenantStatus.SUSPENDED,
      }),
    };
    const service = new TenantsService(
      repository as unknown as TenantsRepository,
      {} as TenantProvisioningService,
    );

    await expect(
      service.changeStatus(
        'tenant-id',
        { status: TenantStatus.SUSPENDED },
        { actorPlatformUserId: 'admin-id' },
      ),
    ).resolves.toMatchObject({ status: TenantStatus.SUSPENDED });
    expect(repository.updateStatusIfCurrent).toHaveBeenCalledWith(
      'tenant-id',
      TenantStatus.ACTIVE,
      TenantStatus.SUSPENDED,
      { actorPlatformUserId: 'admin-id' },
    );
  });

  it('does not allow manually activating a tenant still provisioning', async () => {
    const repository = {
      findById: vi.fn().mockResolvedValue({
        ...activeTenant,
        status: TenantStatus.PROVISIONING,
      }),
      updateStatusIfCurrent: vi.fn(),
    };
    const service = new TenantsService(
      repository as unknown as TenantsRepository,
      {} as TenantProvisioningService,
    );

    await expect(
      service.changeStatus(
        'tenant-id',
        { status: TenantStatus.ACTIVE },
        { actorPlatformUserId: 'admin-id' },
      ),
    ).rejects.toThrow(ConflictException);
    expect(repository.updateStatusIfCurrent).not.toHaveBeenCalled();
  });
});

describe('TenantQueryService', () => {
  it('rejects inverted creation date filters before querying', async () => {
    const repository = {
      findMany: vi.fn(),
    };
    const service = new TenantQueryService(
      repository as unknown as TenantsRepository,
    );

    await expect(
      service.list({
        page: 1,
        limit: 20,
        sortBy: 'createdAt',
        sortOrder: 'desc',
        createdFrom: new Date('2026-02-01T00:00:00.000Z'),
        createdTo: new Date('2026-01-01T00:00:00.000Z'),
      }),
    ).rejects.toThrow(BadRequestException);
    expect(repository.findMany).not.toHaveBeenCalled();
  });
});
