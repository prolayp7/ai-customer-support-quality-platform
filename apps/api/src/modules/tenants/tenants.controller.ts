import {
  Body,
  Controller,
  Get,
  HttpCode,
  HttpStatus,
  Param,
  ParseUUIDPipe,
  Patch,
  Post,
  Query,
  Req,
  UseGuards,
} from '@nestjs/common';
import type { Request } from 'express';
import { CurrentUser } from '../authentication/decorators/current-user.decorator.js';
import { JwtAuthGuard } from '../authentication/guards/jwt-auth.guard.js';
import type { AuthenticatedUser } from '../authentication/interfaces/authenticated-user.interface.js';
import { CreateTenantDto } from './dto/create-tenant.dto.js';
import { TenantQueryDto } from './dto/tenant-query.dto.js';
import { TenantStatusDto } from './dto/tenant-status.dto.js';
import { UpdateTenantDto } from './dto/update-tenant.dto.js';
import { PlatformSuperAdminGuard } from './guards/platform-super-admin.guard.js';
import type { TenantAuditContext } from './interfaces/tenant.interface.js';
import { TenantQueryService } from './services/tenant-query.service.js';
import { TenantProvisioningService } from './services/tenant-provisioning.service.js';
import { TenantsService } from './services/tenants.service.js';

@Controller('tenants')
@UseGuards(JwtAuthGuard, PlatformSuperAdminGuard)
export class TenantsController {
  constructor(
    private readonly tenantsService: TenantsService,
    private readonly tenantQueryService: TenantQueryService,
    private readonly tenantProvisioningService: TenantProvisioningService,
  ) {}

  @Post()
  @HttpCode(HttpStatus.ACCEPTED)
  create(
    @Body() dto: CreateTenantDto,
    @CurrentUser() user: AuthenticatedUser,
    @Req() request: Request,
  ) {
    return this.tenantsService.create(dto, getAuditContext(user, request));
  }

  @Get()
  list(@Query() query: TenantQueryDto) {
    return this.tenantQueryService.list(query);
  }

  @Get(':id')
  get(@Param('id', ParseUUIDPipe) id: string) {
    return this.tenantsService.get(id);
  }

  @Patch(':id')
  update(@Param('id', ParseUUIDPipe) id: string, @Body() dto: UpdateTenantDto) {
    return this.tenantsService.update(id, dto);
  }

  @Get(':id/provisioning')
  getProvisioning(@Param('id', ParseUUIDPipe) id: string) {
    return this.tenantQueryService.getProvisioning(id);
  }

  @Post(':id/provisioning/retry')
  @HttpCode(HttpStatus.ACCEPTED)
  retryProvisioning(
    @Param('id', ParseUUIDPipe) id: string,
    @CurrentUser() user: AuthenticatedUser,
    @Req() request: Request,
  ) {
    return this.tenantProvisioningService.retryFailedProvisioning(
      id,
      getAuditContext(user, request),
    );
  }

  @Get(':id/database')
  getDatabaseInformation(@Param('id', ParseUUIDPipe) id: string) {
    return this.tenantQueryService.getDatabaseInformation(id);
  }

  @Get(':id/health')
  getHealthInformation(@Param('id', ParseUUIDPipe) id: string) {
    return this.tenantQueryService.getHealthInformation(id);
  }

  @Patch(':id/status')
  changeStatus(
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: TenantStatusDto,
    @CurrentUser() user: AuthenticatedUser,
    @Req() request: Request,
  ) {
    return this.tenantsService.changeStatus(
      id,
      dto,
      getAuditContext(user, request),
    );
  }
}

function getAuditContext(
  user: AuthenticatedUser,
  request: Request,
): TenantAuditContext {
  const correlationId = request.headers['x-correlation-id'];

  return {
    actorPlatformUserId: user.id,
    sourceIp: request.ip,
    ...(typeof correlationId === 'string'
      ? { correlationId: correlationId.slice(0, 150) }
      : {}),
  };
}
