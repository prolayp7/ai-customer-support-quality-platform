import { Injectable, UnauthorizedException } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { PrismaService } from '../../../../database/prisma.service.js';
import {
  ACCESS_TOKEN_EXPIRES_IN_SECONDS,
  LOGIN_LOCK_DURATION_MS,
  MAX_FAILED_LOGIN_ATTEMPTS,
} from '../../../../common/constants/common.constants.js';
import { LoginDto } from '../../dto/login.dto.js';
import { RefreshTokenDto } from '../../dto/refresh-token.dto.js';
import type { AuthRequestMetadata } from '../../interfaces/auth-request-metadata.interface.js';
import type {
  AuthenticatedUser,
  PublicAuthenticatedUser,
} from '../../interfaces/authenticated-user.interface.js';
import { PasswordService } from '../password/password.service.js';
import { SessionService } from '../session/session.service.js';
import { TokenService } from '../token/token.service.js';

@Injectable()
export class AuthService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly passwordService: PasswordService,
    private readonly tokenService: TokenService,
    private readonly sessionService: SessionService,
    private readonly config: ConfigService,
  ) {}

  async login(dto: LoginDto, metadata: AuthRequestMetadata) {
    const candidates = await this.prisma.platformUser.findMany({
      where: {
        email: { equals: dto.email.trim(), mode: 'insensitive' },
        identityIssuer: this.config
          .getOrThrow<string>('PLATFORM_ADMIN_IDENTITY_ISSUER')
          .trim(),
      },
      take: 2,
      include: {
        credential: true,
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

    const user = candidates[0];
    if (candidates.length !== 1 || !user || !user.credential) {
      await this.passwordService.verifyDummyPassword(dto.password);
      await this.recordLoginFailure(null, metadata, 'INVALID_CREDENTIALS');
      throw new UnauthorizedException('Invalid email or password.');
    }

    const credential = user.credential;
    const now = new Date();

    if (user.status !== 'ACTIVE') {
      await this.passwordService.verifyDummyPassword(dto.password);
      await this.recordLoginFailure(user.id, metadata, 'INACTIVE_USER');
      throw new UnauthorizedException('Invalid email or password.');
    }

    if (credential.lockedUntil && credential.lockedUntil > now) {
      await this.passwordService.verifyDummyPassword(dto.password);
      await this.recordLoginFailure(user.id, metadata, 'ACCOUNT_LOCKED');
      throw new UnauthorizedException('Invalid email or password.');
    }

    if (credential.lockedUntil) {
      await this.prisma.platformUserCredential.update({
        where: { id: credential.id },
        data: { failedLoginAttempts: 0, lockedUntil: null },
      });
    }

    const passwordMatches = await this.passwordService.verifyPassword(
      credential.passwordHash,
      dto.password,
    );

    if (!passwordMatches) {
      const updatedCredential = await this.prisma.platformUserCredential.update(
        {
          where: { id: credential.id },
          data: { failedLoginAttempts: { increment: 1 } },
          select: { failedLoginAttempts: true },
        },
      );
      const locked =
        updatedCredential.failedLoginAttempts >= MAX_FAILED_LOGIN_ATTEMPTS;

      if (locked) {
        await this.prisma.platformUserCredential.update({
          where: { id: credential.id },
          data: {
            lockedUntil: new Date(now.getTime() + LOGIN_LOCK_DURATION_MS),
          },
        });
      }

      await this.recordLoginFailure(
        user.id,
        metadata,
        locked ? 'ACCOUNT_LOCKED' : 'INVALID_CREDENTIALS',
      );
      throw new UnauthorizedException('Invalid email or password.');
    }

    if (credential.passwordResetRequired) {
      await this.recordLoginFailure(
        user.id,
        metadata,
        'PASSWORD_RESET_REQUIRED',
      );
      throw new UnauthorizedException('Invalid email or password.');
    }

    const passwordHash = (await this.passwordService.needsRehash(
      credential.passwordHash,
    ))
      ? await this.passwordService.hashPassword(dto.password)
      : undefined;

    await this.prisma.platformUserCredential.update({
      where: { id: credential.id },
      data: {
        failedLoginAttempts: 0,
        lockedUntil: null,
        ...(passwordHash ? { passwordHash } : {}),
      },
    });

    const session = await this.sessionService.createSession(user.id, metadata);
    const accessToken = await this.tokenService.createAccessToken(
      user.id,
      session.sessionId,
    );

    return this.createTokenResponse(
      accessToken,
      session.refreshToken,
      this.toAuthenticatedUser(user, session.sessionId),
    );
  }

  async refresh(dto: RefreshTokenDto, metadata: AuthRequestMetadata) {
    const session = await this.sessionService.rotateRefreshToken(
      dto.refreshToken,
      metadata,
    );
    const user = await this.prisma.platformUser.findUnique({
      where: { id: session.platformUserId },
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
      await this.sessionService.revokeSession(
        session.sessionId,
        session.platformUserId,
        metadata,
      );
      throw new UnauthorizedException('Invalid refresh token.');
    }

    const accessToken = await this.tokenService.createAccessToken(
      user.id,
      session.sessionId,
    );

    return this.createTokenResponse(
      accessToken,
      session.refreshToken,
      this.toAuthenticatedUser(user, session.sessionId),
    );
  }

  async logout(
    user: AuthenticatedUser,
    metadata: AuthRequestMetadata,
  ): Promise<{ success: true }> {
    await this.sessionService.revokeSession(user.sessionId, user.id, metadata);
    return { success: true };
  }

  currentUser(user: AuthenticatedUser): PublicAuthenticatedUser {
    return this.toPublicUser(user);
  }

  private createTokenResponse(
    accessToken: string,
    refreshToken: string,
    user: AuthenticatedUser,
  ) {
    return {
      accessToken,
      refreshToken,
      tokenType: 'Bearer' as const,
      expiresIn: ACCESS_TOKEN_EXPIRES_IN_SECONDS,
      user: this.toPublicUser(user),
    };
  }

  private toAuthenticatedUser(
    user: {
      id: string;
      email: string | null;
      displayName: string | null;
      platformRoles: {
        role: {
          code: string;
          permissions: { permission: { code: string } }[];
        };
      }[];
    },
    sessionId: string,
  ): AuthenticatedUser {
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
      sessionId,
      roles,
      permissions,
    };
  }

  private toPublicUser(user: AuthenticatedUser): PublicAuthenticatedUser {
    const { sessionId: _sessionId, ...publicUser } = user;
    return publicUser;
  }

  private async recordLoginFailure(
    platformUserId: string | null,
    metadata: AuthRequestMetadata,
    reason: string,
  ): Promise<void> {
    await this.prisma.platformAuthEvent.create({
      data: {
        actorPlatformUserId: platformUserId,
        eventType: 'LOGIN_FAILURE',
        outcome: 'FAILURE',
        sourceIp: metadata.ipAddress,
        userAgent: metadata.userAgent?.slice(0, 1000),
        correlationId: metadata.correlationId?.slice(0, 150),
        metadata: { reason },
      },
    });
  }
}
