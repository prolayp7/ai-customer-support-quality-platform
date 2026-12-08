import { UnauthorizedException } from '@nestjs/common';
import { describe, expect, it, vi } from 'vitest';
import { PrismaService } from '../../../src/database/prisma.service.js';
import { SessionService } from '../../../src/modules/authentication/services/session/session.service.js';
import { TokenService } from '../../../src/modules/authentication/services/token/token.service.js';

describe('SessionService', () => {
  const metadata = {};

  it('rotates a refresh token while keeping its token family', async () => {
    const tx = {
      platformUserSession: {
        findUnique: vi.fn().mockResolvedValue({
          id: 'old-session',
          platformUserId: 'user-id',
          tokenFamilyId: 'family-id',
          revokedAt: null,
          expiresAt: new Date(Date.now() + 60_000),
          platformUser: { status: 'ACTIVE' },
        }),
        updateMany: vi.fn().mockResolvedValue({ count: 1 }),
        create: vi.fn().mockResolvedValue({ id: 'new-session' }),
      },
      platformAuthEvent: { create: vi.fn().mockResolvedValue({}) },
    };
    const prisma = {
      $transaction: vi.fn((callback: (transaction: typeof tx) => unknown) =>
        callback(tx),
      ),
    } as unknown as PrismaService;
    const tokenService = {
      hashRefreshToken: vi.fn((token: string) => `hash:${token}`),
      createRefreshToken: vi.fn().mockReturnValue('next-refresh-token'),
    } as unknown as TokenService;
    const service = new SessionService(prisma, tokenService);

    await expect(
      service.rotateRefreshToken('current-refresh-token', metadata),
    ).resolves.toEqual({
      sessionId: 'new-session',
      platformUserId: 'user-id',
      refreshToken: 'next-refresh-token',
    });

    expect(tx.platformUserSession.updateMany).toHaveBeenCalledWith(
      expect.objectContaining({
        where: { id: 'old-session', revokedAt: null },
        data: expect.objectContaining({ revokeReason: 'ROTATED' }),
      }),
    );
    expect(tx.platformUserSession.create).toHaveBeenCalledWith(
      expect.objectContaining({
        data: expect.objectContaining({
          tokenFamilyId: 'family-id',
          refreshTokenHash: 'hash:next-refresh-token',
        }),
      }),
    );
    expect(tx.platformAuthEvent.create).toHaveBeenCalledWith(
      expect.objectContaining({
        data: expect.objectContaining({
          eventType: 'REFRESH_SUCCESS',
          outcome: 'SUCCESS',
        }),
      }),
    );
  });

  it('revokes the active token family when a rotated refresh token is reused', async () => {
    const tx = {
      platformUserSession: {
        findUnique: vi.fn().mockResolvedValue({
          id: 'old-session',
          platformUserId: 'user-id',
          tokenFamilyId: 'family-id',
          revokedAt: new Date(),
          expiresAt: new Date(Date.now() + 60_000),
          platformUser: { status: 'ACTIVE' },
        }),
        updateMany: vi.fn().mockResolvedValue({ count: 1 }),
        create: vi.fn(),
      },
      platformAuthEvent: { create: vi.fn().mockResolvedValue({}) },
    };
    const prisma = {
      $transaction: vi.fn((callback: (transaction: typeof tx) => unknown) =>
        callback(tx),
      ),
    } as unknown as PrismaService;
    const tokenService = {
      hashRefreshToken: vi.fn(() => 'token-hash'),
      createRefreshToken: vi.fn(),
    } as unknown as TokenService;
    const service = new SessionService(prisma, tokenService);

    await expect(
      service.rotateRefreshToken('reused-refresh-token', metadata),
    ).rejects.toThrow(UnauthorizedException);

    expect(tx.platformUserSession.updateMany).toHaveBeenCalledWith(
      expect.objectContaining({
        where: { tokenFamilyId: 'family-id', revokedAt: null },
        data: expect.objectContaining({
          revokeReason: 'REFRESH_TOKEN_REUSE',
        }),
      }),
    );
    expect(tx.platformAuthEvent.create).toHaveBeenCalledWith(
      expect.objectContaining({
        data: expect.objectContaining({
          eventType: 'REFRESH_TOKEN_REUSE',
          outcome: 'FAILURE',
        }),
      }),
    );
  });
});
