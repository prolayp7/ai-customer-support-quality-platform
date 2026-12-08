import {
  BadRequestException,
  ConflictException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { Prisma } from '../../../generated/prisma/client.js';
import { CreateTenantDto } from '../dto/create-tenant.dto.js';
import { TenantStatusDto } from '../dto/tenant-status.dto.js';
import { UpdateTenantDto } from '../dto/update-tenant.dto.js';
import { TenantStatus } from '../enums/tenant-status.enum.js';
import type { TenantAuditContext } from '../interfaces/tenant.interface.js';
import { TenantsRepository } from '../repositories/tenants.repository.js';
import { TenantProvisioningService } from './tenant-provisioning.service.js';

@Injectable()
export class TenantsService {
  constructor(
    private readonly tenantsRepository: TenantsRepository,
    private readonly tenantProvisioningService: TenantProvisioningService,
  ) {}

  create(dto: CreateTenantDto, context: TenantAuditContext) {
    return this.tenantProvisioningService.createTenant(dto, context);
  }

  async get(id: string) {
    const tenant = await this.tenantsRepository.findById(id);
    if (!tenant) {
      throw new NotFoundException('Tenant not found.');
    }

    return tenant;
  }

  async update(id: string, dto: UpdateTenantDto) {
    const data: Prisma.TenantUpdateInput = {};
    if (dto.name !== undefined) data.name = dto.name;
    if (dto.defaultTimezone !== undefined) {
      data.defaultTimezone = dto.defaultTimezone;
    }
    if (dto.defaultLocale !== undefined) data.defaultLocale = dto.defaultLocale;

    if (Object.keys(data).length === 0) {
      throw new BadRequestException('At least one tenant field is required.');
    }

    try {
      return await this.tenantsRepository.update(id, data);
    } catch (error) {
      if (isMissingRecordError(error)) {
        throw new NotFoundException('Tenant not found.');
      }

      throw error;
    }
  }

  async changeStatus(
    id: string,
    dto: TenantStatusDto,
    context: TenantAuditContext,
  ) {
    const tenant = await this.get(id);
    if (tenant.status === dto.status) {
      return tenant;
    }

    if (!isAdministratorTransition(tenant.status, dto.status)) {
      throw new ConflictException(
        `Tenant status cannot transition from ${tenant.status} to ${dto.status}.`,
      );
    }

    const updated = await this.tenantsRepository.updateStatusIfCurrent(
      id,
      tenant.status,
      dto.status,
      context,
    );
    if (!updated) {
      throw new ConflictException(
        'Tenant status changed concurrently; reload and try again.',
      );
    }

    return updated;
  }
}

function isAdministratorTransition(
  current: string,
  next: TenantStatus,
): boolean {
  if (current === TenantStatus.ACTIVE) {
    return (
      next === TenantStatus.SUSPENDED || next === TenantStatus.DEPROVISIONING
    );
  }

  return (
    current === TenantStatus.SUSPENDED &&
    (next === TenantStatus.ACTIVE || next === TenantStatus.DEPROVISIONING)
  );
}

function isMissingRecordError(
  error: unknown,
): error is Prisma.PrismaClientKnownRequestError {
  return (
    error instanceof Prisma.PrismaClientKnownRequestError &&
    error.code === 'P2025'
  );
}
