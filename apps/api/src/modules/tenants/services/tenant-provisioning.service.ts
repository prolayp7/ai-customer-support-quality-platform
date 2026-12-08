import { ConflictException, Inject, Injectable } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { Prisma } from '../../../generated/prisma/client.js';
import { CreateTenantDto } from '../dto/create-tenant.dto.js';
import type { TenantAuditContext } from '../interfaces/tenant.interface.js';
import {
  TENANT_PLACEMENT_STRATEGY,
  type TenantPlacementStrategy,
} from '../interfaces/tenant-provisioning.interface.js';
import { TenantsRepository } from '../repositories/tenants.repository.js';

@Injectable()
export class TenantProvisioningService {
  private readonly environment: string;

  constructor(
    private readonly tenantsRepository: TenantsRepository,
    config: ConfigService,
    @Inject(TENANT_PLACEMENT_STRATEGY)
    private readonly placementStrategy: TenantPlacementStrategy,
  ) {
    this.environment =
      (
        config.get<string>('PLATFORM_ENVIRONMENT') ??
        config.get<string>('NODE_ENV') ??
        'development'
      ).trim() || 'development';
  }

  async createTenant(dto: CreateTenantDto, context: TenantAuditContext) {
    try {
      return await this.tenantsRepository.createWithProvisioning(
        {
          name: dto.name,
          slug: dto.slug,
          defaultTimezone: dto.defaultTimezone,
          defaultLocale: dto.defaultLocale,
          ...(dto.domain ? { domain: dto.domain } : {}),
        },
        context,
        this.placementStrategy,
        this.environment,
      );
    } catch (error) {
      if (isUniqueConstraintError(error)) {
        throw new ConflictException(
          'A tenant with this slug or domain already exists.',
        );
      }

      throw error;
    }
  }

  retryFailedProvisioning(tenantId: string, context: TenantAuditContext) {
    return this.tenantsRepository.retryFailedProvisioning(tenantId, context);
  }
}

function isUniqueConstraintError(
  error: unknown,
): error is Prisma.PrismaClientKnownRequestError {
  return (
    error instanceof Prisma.PrismaClientKnownRequestError &&
    error.code === 'P2002'
  );
}
