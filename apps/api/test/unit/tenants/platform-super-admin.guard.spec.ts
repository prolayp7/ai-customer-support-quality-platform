import {
  ExecutionContext,
  ForbiddenException,
  UnauthorizedException,
} from '@nestjs/common';
import { describe, expect, it } from 'vitest';
import { PlatformSuperAdminGuard } from '../../../src/modules/tenants/guards/platform-super-admin.guard.js';

function createContext(user?: {
  id: string;
  email: string | null;
  displayName: string | null;
  sessionId: string;
  roles: string[];
  permissions: string[];
}) {
  return {
    switchToHttp: () => ({ getRequest: () => ({ user }) }),
  } as unknown as ExecutionContext;
}

describe('PlatformSuperAdminGuard', () => {
  const guard = new PlatformSuperAdminGuard();

  it('rejects missing authentication', () => {
    expect(() => guard.canActivate(createContext())).toThrow(
      UnauthorizedException,
    );
  });

  it('rejects authenticated users without the super-admin role', () => {
    expect(() =>
      guard.canActivate(
        createContext({
          id: 'user-id',
          email: null,
          displayName: null,
          sessionId: 'session-id',
          roles: ['platform_operations'],
          permissions: [],
        }),
      ),
    ).toThrow(ForbiddenException);
  });

  it('allows the seeded platform super-admin role', () => {
    expect(
      guard.canActivate(
        createContext({
          id: 'admin-id',
          email: null,
          displayName: null,
          sessionId: 'session-id',
          roles: ['platform_super_admin'],
          permissions: [],
        }),
      ),
    ).toBe(true);
  });
});
