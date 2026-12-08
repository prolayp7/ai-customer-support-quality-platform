import {
  BadRequestException,
  ConflictException,
  Injectable,
  InternalServerErrorException,
  NotFoundException,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import * as argon2 from 'argon2';
import { AdministratorBootstrapRepository } from '../repository/administrator-bootstrap.repository.js';
import { BootstrapAdministratorDto } from '../dto/bootstrap-administrator.dto.js';
import type { BootstrapRequestMetadata } from '../interfaces/bootstrap-result.interface.js';

@Injectable()
export class AdministratorBootstrapService {
  constructor(
    private readonly config: ConfigService,
    private readonly repository: AdministratorBootstrapRepository,
  ) {}

  async bootstrap(
    dto: BootstrapAdministratorDto,
    metadata: BootstrapRequestMetadata,
  ) {
    if (dto.password !== dto.confirmPassword) {
      throw new BadRequestException('Password confirmation does not match.');
    }

    const issuer = this.config
      .getOrThrow<string>('PLATFORM_ADMIN_IDENTITY_ISSUER')
      .trim();
    const subject = this.config
      .getOrThrow<string>('PLATFORM_ADMIN_IDENTITY_SUBJECT')
      .trim();

    if (!issuer || !subject) {
      throw new InternalServerErrorException(
        'Platform administrator identity is not configured.',
      );
    }

    const passwordHash = await argon2.hash(dto.password, {
      type: argon2.argon2id,
      memoryCost: 19_456,
      timeCost: 2,
      parallelism: 1,
    });

    try {
      return await this.repository.createInitialCredential({
        issuer,
        subject,
        passwordHash,
        metadata,
      });
    } catch (error) {
      if (
        error instanceof ConflictException ||
        error instanceof NotFoundException
      ) {
        throw error;
      }
      throw error;
    }
  }
}
