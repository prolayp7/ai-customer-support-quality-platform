import { Module } from '@nestjs/common';
import { ConfigModule } from '@nestjs/config';
import { PrismaModule } from '../../database/prisma.module.js';
import { ActiveDatabaseClusterPlacementStrategy } from './services/active-database-cluster-placement.strategy.js';
import { TenantQueryService } from './services/tenant-query.service.js';
import { TenantProvisioningService } from './services/tenant-provisioning.service.js';
import { TenantsService } from './services/tenants.service.js';
import { TenantsController } from './tenants.controller.js';
import { PlatformSuperAdminGuard } from './guards/platform-super-admin.guard.js';
import { TenantsRepository } from './repositories/tenants.repository.js';
import { TENANT_PLACEMENT_STRATEGY } from './interfaces/tenant-provisioning.interface.js';

@Module({
  imports: [ConfigModule, PrismaModule],
  controllers: [TenantsController],
  providers: [
    TenantsRepository,
    TenantQueryService,
    TenantProvisioningService,
    TenantsService,
    PlatformSuperAdminGuard,
    {
      provide: TENANT_PLACEMENT_STRATEGY,
      useClass: ActiveDatabaseClusterPlacementStrategy,
    },
  ],
})
export class TenantsModule {}
