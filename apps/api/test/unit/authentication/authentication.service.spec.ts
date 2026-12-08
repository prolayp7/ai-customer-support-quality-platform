import { UnauthorizedException } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { PrismaService } from '../../../src/database/prisma.service.js';
import { AuthService } from '../../../src/modules/authentication/services/auth/auth.service.js';
import { PasswordService } from '../../../src/modules/authentication/services/password/password.service.js';
import { SessionService } from '../../../src/modules/authentication/services/session/session.service.js';
import { TokenService } from '../../../src/modules/authentication/services/token/token.service.js';

describe('AuthService', () => {
  const prisma = {
    platformUser: {
      findMany: vi.fn(),
      findUnique: vi.fn(),
    },
    platformUserCredential: { update: vi.fn() },
    platformAuthEvent: { create: vi.fn() },
  } as unknown as PrismaService;
  const passwordService = {
    verifyPassword: vi.fn(),
    verifyDummyPassword: vi.fn(),
    needsRehash: vi.fn(),
    hashPassword: vi.fn(),
  } as unknown as PasswordService;
  const tokenService = {
    createAccessToken: vi.fn(),
  } as unknown as TokenService;
  const sessionService = {
    createSession: vi.fn(),
    rotateRefreshToken: vi.fn(),
    revokeSession: vi.fn(),
  } as unknown as SessionService;
  const config = {
    getOrThrow: vi.fn().mockReturnValue('http://localhost:3000'),
  } as unknown as ConfigService;
  const service = new AuthService(
    prisma,
    passwordService,
    tokenService,
    sessionService,
    config,
  );
  const metadata = {};
  const candidate = {
    id: 'user-id',
    email: 'person@example.com',
    displayName: 'Person',
    status: 'ACTIVE',
    credential: {
      id: 'credential-id',
      passwordHash: 'stored-hash',
      failedLoginAttempts: 0,
      lockedUntil: null,
    },
    platformRoles: [
      {
        role: {
          code: 'platform_admin',
          permissions: [
            { permission: { code: 'tenant.read' } },
            { permission: { code: 'tenant.read' } },
          ],
        },
      },
    ],
  };

  beforeEach(() => {
    vi.clearAllMocks();
  });

  it('creates a session and returns current roles after valid credentials', async () => {
    prisma.platformUser.findMany.mockResolvedValue([candidate]);
    passwordService.verifyPassword.mockResolvedValue(true);
    passwordService.needsRehash.mockResolvedValue(false);
    prisma.platformUserCredential.update.mockResolvedValue({});
    sessionService.createSession.mockResolvedValue({
      sessionId: 'session-id',
      refreshToken: 'opaque-refresh-token',
    });
    tokenService.createAccessToken.mockResolvedValue('signed-access-token');

    await expect(
      service.login(
        { email: 'person@example.com', password: 'valid password' },
        metadata,
      ),
    ).resolves.toEqual({
      accessToken: 'signed-access-token',
      refreshToken: 'opaque-refresh-token',
      tokenType: 'Bearer',
      expiresIn: 900,
      user: {
        id: 'user-id',
        email: 'person@example.com',
        displayName: 'Person',
        roles: ['platform_admin'],
        permissions: ['tenant.read'],
      },
    });
    expect(sessionService.createSession.mock.lastCall).toEqual([
      'user-id',
      metadata,
    ]);
    expect(tokenService.createAccessToken.mock.lastCall).toEqual([
      'user-id',
      'session-id',
    ]);
  });

  it('increments failed attempts and uses a generic error for a wrong password', async () => {
    prisma.platformUser.findMany.mockResolvedValue([candidate]);
    passwordService.verifyPassword.mockResolvedValue(false);
    prisma.platformUserCredential.update.mockResolvedValue({
      failedLoginAttempts: 1,
    });
    prisma.platformAuthEvent.create.mockResolvedValue({});

    await expect(
      service.login(
        { email: 'person@example.com', password: 'wrong password' },
        metadata,
      ),
    ).rejects.toThrow(UnauthorizedException);

    expect(prisma.platformUserCredential.update.mock.calls[0]?.[0]).toEqual(
      expect.objectContaining({
        data: { failedLoginAttempts: { increment: 1 } },
      }),
    );
    expect(prisma.platformAuthEvent.create.mock.calls[0]?.[0]).toEqual(
      expect.objectContaining({
        data: expect.objectContaining({
          eventType: 'LOGIN_FAILURE',
          outcome: 'FAILURE',
          metadata: { reason: 'INVALID_CREDENTIALS' },
        }),
      }),
    );
  });

  it('locks the credential after the configured number of failed attempts', async () => {
    prisma.platformUser.findMany.mockResolvedValue([candidate]);
    passwordService.verifyPassword.mockResolvedValue(false);
    prisma.platformUserCredential.update
      .mockResolvedValueOnce({ failedLoginAttempts: 5 })
      .mockResolvedValueOnce({});
    prisma.platformAuthEvent.create.mockResolvedValue({});

    await expect(
      service.login(
        { email: 'person@example.com', password: 'wrong password' },
        metadata,
      ),
    ).rejects.toThrow(UnauthorizedException);

    expect(prisma.platformUserCredential.update.mock.lastCall?.[0]).toEqual(
      expect.objectContaining({
        where: { id: 'credential-id' },
        data: { lockedUntil: expect.any(Date) },
      }),
    );
  });

  it('does not disclose whether an email is registered', async () => {
    prisma.platformUser.findMany.mockResolvedValue([]);
    prisma.platformAuthEvent.create.mockResolvedValue({});

    await expect(
      service.login(
        { email: 'missing@example.com', password: 'any password' },
        metadata,
      ),
    ).rejects.toThrow('Invalid email or password.');

    expect(passwordService.verifyPassword.mock.calls).toHaveLength(0);
    expect(passwordService.verifyDummyPassword.mock.lastCall).toEqual([
      'any password',
    ]);
    expect(prisma.platformAuthEvent.create.mock.calls[0]?.[0]).toEqual(
      expect.objectContaining({
        data: expect.objectContaining({
          actorPlatformUserId: null,
          eventType: 'LOGIN_FAILURE',
        }),
      }),
    );
  });
});
