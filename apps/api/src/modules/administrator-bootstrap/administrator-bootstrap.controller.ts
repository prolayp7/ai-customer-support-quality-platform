import {
  Body,
  Controller,
  HttpCode,
  HttpStatus,
  Post,
  Req,
  UseGuards,
} from '@nestjs/common';
import type { Request } from 'express';
import { AdministratorBootstrapService } from './services/administrator-bootstrap.service.js';
import { BootstrapAdministratorDto } from './dto/bootstrap-administrator.dto.js';
import { BootstrapSetupGuard } from './guards/bootstrap-setup.guard.js';

@Controller('platform/bootstrap')
export class AdministratorBootstrapController {
  constructor(
    private readonly bootstrapService: AdministratorBootstrapService,
  ) {}

  @Post('administrator')
  @HttpCode(HttpStatus.CREATED)
  @UseGuards(BootstrapSetupGuard)
  bootstrap(
    @Body() dto: BootstrapAdministratorDto,
    @Req() request: Request,
  ) {
    return this.bootstrapService.bootstrap(dto, {
      ipAddress: request.ip,
      userAgent: request.get('user-agent') ?? undefined,
      correlationId:
        (request.headers['x-correlation-id'] as string | undefined) ??
        undefined,
    });
  }
}
