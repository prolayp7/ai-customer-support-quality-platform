import { Module } from '@nestjs/common';
import { ConfigModule } from '@nestjs/config';
import { PrismaModule } from '../../database/prisma.module.js';
import { AdministratorBootstrapService } from './services/administrator-bootstrap.service.js';
import { AdministratorBootstrapController } from './administrator-bootstrap.controller.js';
import { AdministratorBootstrapRepository } from './repository/administrator-bootstrap.repository.js';
import { BootstrapSetupGuard } from './guards/bootstrap-setup.guard.js';

@Module({
  imports: [ConfigModule, PrismaModule],
  controllers: [AdministratorBootstrapController],
  providers: [
    AdministratorBootstrapService,
    AdministratorBootstrapRepository,
    BootstrapSetupGuard,
  ],
})
export class AdministratorBootstrapModule {}
