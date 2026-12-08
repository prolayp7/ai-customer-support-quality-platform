import { Injectable, UnauthorizedException } from '@nestjs/common';
import { randomUUID } from 'node:crypto';
import { PrismaService } from '../../../../database/prisma.service.js';
import type { Prisma } from '../../../../generated/prisma/client.js';
import { REFRESH_TOKEN_TTL_MS } from '../../../../common/constants/common.constants.js';
import type { AuthRequestMetadata } from '../../interfaces/auth-request-metadata.interface.js';
import { TokenService } from '../token/token.service.js';

@Injectable()
export class SessionService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly tokenService: TokenService,
  ) {}

  async createSession(
    platformUserId: string,
    metadata: AuthRequestMetadata,
  ): Promise<{ sessionId: string; refreshToken: string }> {
    const refreshToken = this.tokenService.createRefreshToken();
    const now = new Date();
    const session = await this.prisma.$transaction(async (tx) => {
      const created = await tx.platformUserSession.create({
        data: {
          platformUserId,
          tokenFamilyId: randomUUID(),
          refreshTokenHash: this.tokenService.hashRefreshToken(refreshToken),
          userAgent: metadata.userAgent?.slice(0, 1000),
          ipAddress: metadata.ipAddress,
          expiresAt: new Date(now.getTime() + REFRESH_TOKEN_TTL_MS),
        },
        select: { id: true },
      });

      await tx.platformAuthEvent.create({
        data: {
          actorPlatformUserId: platformUserId,
          eventType: 'LOGIN_SUCCESS',
          outcome: 'SUCCESS',
          sourceIp: metadata.ipAddress,
          userAgent: metadata.userAgent?.slice(0, 1000),
          correlationId: metadata.correlationId?.slice(0, 150),
          metadata: { method: 'password' },
        },
      });

      return created;
    });

    return { sessionId: session.id, refreshToken };
  }

  async rotateRefreshToken(
    refreshToken: string,
    metadata: AuthRequestMetadata,
  ): Promise<{
    sessionId: string;
    platformUserId: string;
    refreshToken: string;
  }> {
    const hashedToken = this.tokenService.hashRefreshToken(refreshToken);
    const now = new Date();

    const result = await this.prisma.$transaction(async (tx) => {
      const session = await tx.platformUserSession.findUnique({
        where: { refreshTokenHash: hashedToken },
        select: {
          id: true,
          platformUserId: true,
          tokenFamilyId: true,
          revokedAt: true,
          expiresAt: true,
          platformUser: { select: { status: true } },
        },
      });

      if (!session) {
        await tx.platformAuthEvent.create({
          data: {
            eventType: 'REFRESH_FAILURE',
            outcome: 'FAILURE',
            sourceIp: metadata.ipAddress,
            userAgent: metadata.userAgent?.slice(0, 1000),
            correlationId: metadata.correlationId?.slice(0, 150),
            metadata: { reason: 'INVALID_REFRESH_TOKEN' },
          },
        });
        return { kind: 'invalid' as const };
      }

      if (session.revokedAt) {
        await this.revokeTokenFamily(tx, session.tokenFamilyId, now);
        await tx.platformAuthEvent.create({
          data: {
            actorPlatformUserId: session.platformUserId,
            eventType: 'REFRESH_TOKEN_REUSE',
            outcome: 'FAILURE',
            sourceIp: metadata.ipAddress,
            userAgent: metadata.userAgent?.slice(0, 1000),
            correlationId: metadata.correlationId?.slice(0, 150),
            metadata: { reason: 'REVOKED_TOKEN_REUSED' },
          },
        });
        return { kind: 'reused' as const };
      }

      if (
        session.expiresAt <= now ||
        session.platformUser.status !== 'ACTIVE'
      ) {
        const userIsActive = session.platformUser.status === 'ACTIVE';
        if (userIsActive) {
          await tx.platformUserSession.updateMany({
            where: { id: session.id, revokedAt: null },
            data: { revokedAt: now, revokeReason: 'EXPIRED' },
          });
        } else {
          await this.revokeTokenFamily(tx, session.tokenFamilyId, now);
        }

        await tx.platformAuthEvent.create({
          data: {
            actorPlatformUserId: session.platformUserId,
            eventType: 'REFRESH_FAILURE',
            outcome: 'FAILURE',
            sourceIp: metadata.ipAddress,
            userAgent: metadata.userAgent?.slice(0, 1000),
            correlationId: metadata.correlationId?.slice(0, 150),
            metadata: {
              reason: userIsActive ? 'EXPIRED_REFRESH_TOKEN' : 'INACTIVE_USER',
            },
          },
        });
        return { kind: 'invalid' as const };
      }

      const revoked = await tx.platformUserSession.updateMany({
        where: { id: session.id, revokedAt: null },
        data: { revokedAt: now, revokeReason: 'ROTATED', lastUsedAt: now },
      });

      if (revoked.count !== 1) {
        await this.revokeTokenFamily(tx, session.tokenFamilyId, now);
        await tx.platformAuthEvent.create({
          data: {
            actorPlatformUserId: session.platformUserId,
            eventType: 'REFRESH_TOKEN_REUSE',
            outcome: 'FAILURE',
            sourceIp: metadata.ipAddress,
            userAgent: metadata.userAgent?.slice(0, 1000),
            correlationId: metadata.correlationId?.slice(0, 150),
            metadata: { reason: 'CONCURRENT_REFRESH_TOKEN_REUSE' },
          },
        });
        return { kind: 'reused' as const };
      }

      const nextRefreshToken = this.tokenService.createRefreshToken();
      const nextSession = await tx.platformUserSession.create({
        data: {
          platformUserId: session.platformUserId,
          tokenFamilyId: session.tokenFamilyId,
          refreshTokenHash:
            this.tokenService.hashRefreshToken(nextRefreshToken),
          userAgent: metadata.userAgent?.slice(0, 1000),
          ipAddress: metadata.ipAddress,
          expiresAt: new Date(now.getTime() + REFRESH_TOKEN_TTL_MS),
        },
        select: { id: true },
      });

      await tx.platformAuthEvent.create({
        data: {
          actorPlatformUserId: session.platformUserId,
          eventType: 'REFRESH_SUCCESS',
          outcome: 'SUCCESS',
          sourceIp: metadata.ipAddress,
          userAgent: metadata.userAgent?.slice(0, 1000),
          correlationId: metadata.correlationId?.slice(0, 150),
          metadata: { tokenRotated: true },
        },
      });

      return {
        kind: 'rotated' as const,
        sessionId: nextSession.id,
        platformUserId: session.platformUserId,
        refreshToken: nextRefreshToken,
      };
    });

    if (result.kind !== 'rotated') {
      throw new UnauthorizedException('Invalid refresh token.');
    }

    return {
      sessionId: result.sessionId,
      platformUserId: result.platformUserId,
      refreshToken: result.refreshToken,
    };
  }

  async revokeSession(
    sessionId: string,
    platformUserId: string,
    metadata: AuthRequestMetadata,
  ): Promise<void> {
    await this.prisma.$transaction(async (tx) => {
      await tx.platformUserSession.updateMany({
        where: {
          id: sessionId,
          platformUserId,
          revokedAt: null,
        },
        data: { revokedAt: new Date(), revokeReason: 'LOGOUT' },
      });

      await tx.platformAuthEvent.create({
        data: {
          actorPlatformUserId: platformUserId,
          eventType: 'LOGOUT_SUCCESS',
          outcome: 'SUCCESS',
          sourceIp: metadata.ipAddress,
          userAgent: metadata.userAgent?.slice(0, 1000),
          correlationId: metadata.correlationId?.slice(0, 150),
        },
      });
    });
  }

  async isSessionActive(
    sessionId: string,
    platformUserId: string,
  ): Promise<boolean> {
    const session = await this.prisma.platformUserSession.findFirst({
      where: {
        id: sessionId,
        platformUserId,
        revokedAt: null,
        expiresAt: { gt: new Date() },
        platformUser: { status: 'ACTIVE' },
      },
      select: { id: true },
    });

    return session !== null;
  }

  private async revokeTokenFamily(
    tx: Prisma.TransactionClient,
    tokenFamilyId: string,
    revokedAt: Date,
  ): Promise<void> {
    await tx.platformUserSession.updateMany({
      where: { tokenFamilyId, revokedAt: null },
      data: {
        revokedAt,
        revokeReason: 'REFRESH_TOKEN_REUSE',
      },
    });
  }
}
