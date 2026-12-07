import {
  CanActivate,
  ExecutionContext,
  ForbiddenException,
  Injectable,
  NotFoundException,
  UnauthorizedException,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { timingSafeEqual } from 'node:crypto';
import type { Request } from 'express';

@Injectable()
export class BootstrapSetupGuard implements CanActivate {
  constructor(private readonly config: ConfigService) {}

  canActivate(context: ExecutionContext): boolean {
    if (this.config.get<string>('PLATFORM_BOOTSTRAP_ENABLED') !== 'true') {
      throw new NotFoundException();
    }

    const expectedSecret = this.config.get<string>(
      'PLATFORM_BOOTSTRAP_SECRET',
    );
    if (!expectedSecret || Buffer.byteLength(expectedSecret, 'utf8') < 32) {
      throw new ForbiddenException(
        'Bootstrap secret is not configured correctly.',
      );
    }

    const request = context.switchToHttp().getRequest<Request>();
    const header = request.headers['x-platform-bootstrap-secret'];
    const providedSecret = Array.isArray(header) ? header[0] : header;

    if (!providedSecret) {
      throw new UnauthorizedException('Invalid bootstrap authorization.');
    }

    const expected = Buffer.from(expectedSecret, 'utf8');
    const provided = Buffer.from(providedSecret, 'utf8');

    if (
      expected.length !== provided.length ||
      !timingSafeEqual(expected, provided)
    ) {
      throw new UnauthorizedException('Invalid bootstrap authorization.');
    }

    return true;
  }
}
