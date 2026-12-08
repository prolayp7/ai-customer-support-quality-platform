import { Injectable, UnauthorizedException } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { PassportStrategy } from '@nestjs/passport';
import { ExtractJwt, Strategy } from 'passport-jwt';
import { PrismaService } from '../../../database/prisma.service.js';
import type { AuthenticatedUser } from '../interfaces/authenticated-user.interface.js';
import { SessionService } from '../services/session/session.service.js';

interface AccessTokenPayload {
  sub?: unknown;
  sid?: unknown;
}

@Injectable()
export class JwtStrategy extends PassportStrategy(Strategy) {
  constructor(
    config: ConfigService,
    private readonly prisma: PrismaService,
    private readonly sessionService: SessionService,
  ) {
    const secret = config.getOrThrow<string>('JWT_ACCESS_SECRET');
    const issuer = config
      .getOrThrow<string>('PLATFORM_ADMIN_IDENTITY_ISSUER')
      .trim();

    super({
      jwtFromRequest: ExtractJwt.fromAuthHeaderAsBearerToken(),
      ignoreExpiration: false,
      secretOrKey: secret,
      issuer,
      algorithms: ['HS256'],
    });
  }

  async validate(payload: AccessTokenPayload): Promise<AuthenticatedUser> {
    if (typeof payload.sub !== 'string' || typeof payload.sid !== 'string') {
      throw new UnauthorizedException();
    }

    const sessionIsActive = await this.sessionService.isSessionActive(
      payload.sid,
      payload.sub,
    );
    if (!sessionIsActive) {
      throw new UnauthorizedException();
    }

    const user = await this.prisma.platformUser.findUnique({
      where: { id: payload.sub },
      select: {
        id: true,
        email: true,
        displayName: true,
        status: true,
        platformRoles: {
          include: {
            role: {
              include: {
                permissions: { include: { permission: true } },
              },
            },
          },
        },
      },
    });

    if (!user || user.status !== 'ACTIVE') {
      throw new UnauthorizedException();
    }

    const roles = user.platformRoles.map(({ role }) => role.code);
    const permissions = [
      ...new Set(
        user.platformRoles.flatMap(({ role }) =>
          role.permissions.map(({ permission }) => permission.code),
        ),
      ),
    ];

    return {
      id: user.id,
      email: user.email,
      displayName: user.displayName,
      sessionId: payload.sid,
      roles,
      permissions,
    };
  }
}
