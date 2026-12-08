import { ConflictException, ValidationPipe } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { JwtModule, JwtService } from '@nestjs/jwt';
import { Test } from '@nestjs/testing';
import { PassportModule } from '@nestjs/passport';
import type { INestApplication } from '@nestjs/common';
import request from 'supertest';
import type { App } from 'supertest/types.js';
import { PrismaService } from '../../src/database/prisma.service.js';
import { SessionService } from '../../src/modules/authentication/services/session/session.service.js';
import { JwtAuthGuard } from '../../src/modules/authentication/guards/jwt-auth.guard.js';
import { JwtStrategy } from '../../src/modules/authentication/strategies/jwt.strategy.js';
import { PlatformSuperAdminGuard } from '../../src/modules/tenants/guards/platform-super-admin.guard.js';
import { TenantsController } from '../../src/modules/tenants/tenants.controller.js';
import { TenantQueryService } from '../../src/modules/tenants/services/tenant-query.service.js';
import { TenantProvisioningService } from '../../src/modules/tenants/services/tenant-provisioning.service.js';
import { TenantsService } from '../../src/modules/tenants/services/tenants.service.js';

describe('Tenant management authorization (e2e)', () => {
  let app: INestApplication<App>;
  let jwtService: JwtService;
  const secret = 'test-only-jwt-secret-not-for-production-123456789';
  const issuer = 'http://localhost:3000';
  const tenantsService = {
    create: vi.fn().mockResolvedValue({
      tenant: {
        id: 'tenant-id',
        name: 'Example Tenant',
        slug: 'example-tenant',
        status: 'PROVISIONING',
      },
    }),
    update: vi.fn(),
    get: vi.fn(),
    changeStatus: vi.fn(),
  };
  const tenantQueryService = {
    list: vi.fn().mockResolvedValue({
      data: [],
      meta: { page: 1, limit: 20, total: 0, totalPages: 0 },
    }),
    getProvisioning: vi.fn(),
    getDatabaseInformation: vi.fn(),
    getHealthInformation: vi.fn(),
  };
  const tenantProvisioningService = {
    retryFailedProvisioning: vi.fn(),
  };

  beforeAll(async () => {
    const prisma = {
      platformUser: {
        findUnique: vi.fn(async ({ where }: { where: { id: string } }) => ({
          id: where.id,
          email: `${where.id}@example.com`,
          displayName: 'Test User',
          status: 'ACTIVE',
          platformRoles: [
            {
              role: {
                code:
                  where.id === 'admin-id'
                    ? 'platform_super_admin'
                    : 'platform_operations',
                permissions: [],
              },
            },
          ],
        })),
      },
    } as unknown as PrismaService;
    const config = {
      getOrThrow: (key: string) =>
        key === 'JWT_ACCESS_SECRET' ? secret : issuer,
    };

    const moduleRef = await Test.createTestingModule({
      imports: [
        PassportModule.register({ defaultStrategy: 'jwt' }),
        JwtModule.register({
          secret,
          signOptions: { issuer, algorithm: 'HS256' },
        }),
      ],
      controllers: [TenantsController],
      providers: [
        JwtAuthGuard,
        JwtStrategy,
        PlatformSuperAdminGuard,
        { provide: ConfigService, useValue: config },
        { provide: PrismaService, useValue: prisma },
        {
          provide: SessionService,
          useValue: { isSessionActive: vi.fn().mockResolvedValue(true) },
        },
        { provide: TenantsService, useValue: tenantsService },
        { provide: TenantQueryService, useValue: tenantQueryService },
        {
          provide: TenantProvisioningService,
          useValue: tenantProvisioningService,
        },
      ],
    }).compile();

    app = moduleRef.createNestApplication();
    app.setGlobalPrefix('api/v1');
    app.useGlobalPipes(
      new ValidationPipe({
        whitelist: true,
        forbidNonWhitelisted: true,
        transform: true,
      }),
    );
    await app.init();
    jwtService = app.get(JwtService);
  });

  afterAll(async () => {
    await app.close();
  });

  it('rejects unauthenticated tenant creation', async () => {
    await request(app.getHttpServer())
      .post('/api/v1/tenants')
      .send({ name: 'Example Tenant', slug: 'example-tenant' })
      .expect(401);
  });

  it('forbids tenant creation by authenticated users without the super-admin role', async () => {
    const token = jwtService.sign({
      sub: 'operator-id',
      sid: 'active-session',
    });

    await request(app.getHttpServer())
      .post('/api/v1/tenants')
      .set('Authorization', `Bearer ${token}`)
      .send({ name: 'Example Tenant', slug: 'example-tenant' })
      .expect(403);
  });

  it('accepts tenant creation for the platform super admin', async () => {
    const token = jwtService.sign({
      sub: 'admin-id',
      sid: 'active-session',
    });

    await request(app.getHttpServer())
      .post('/api/v1/tenants')
      .set('Authorization', `Bearer ${token}`)
      .send({ name: 'Example Tenant', slug: 'Example Tenant' })
      .expect(202)
      .expect(({ body }) => {
        expect(body.tenant.status).toBe('PROVISIONING');
      });

    expect(tenantsService.create).toHaveBeenCalledWith(
      expect.objectContaining({
        name: 'Example Tenant',
        slug: 'example-tenant',
      }),
      expect.objectContaining({ actorPlatformUserId: 'admin-id' }),
    );
  });

  it('returns conflict when the tenant service reports a duplicate slug', async () => {
    const token = jwtService.sign({
      sub: 'admin-id',
      sid: 'active-session',
    });
    tenantsService.create.mockRejectedValueOnce(
      new ConflictException('A tenant with this slug already exists.'),
    );

    await request(app.getHttpServer())
      .post('/api/v1/tenants')
      .set('Authorization', `Bearer ${token}`)
      .send({ name: 'Example Tenant', slug: 'example-tenant' })
      .expect(409);
  });

  it('returns paginated tenant listings and tenant details', async () => {
    const token = jwtService.sign({
      sub: 'admin-id',
      sid: 'active-session',
    });
    const tenantId = '11111111-1111-4111-8111-111111111111';
    tenantQueryService.list.mockResolvedValueOnce({
      data: [],
      meta: { page: 2, limit: 5, total: 0, totalPages: 0 },
    });
    tenantsService.get.mockResolvedValueOnce({
      id: tenantId,
      name: 'Example Tenant',
      slug: 'example-tenant',
      status: 'PROVISIONING',
    });

    await request(app.getHttpServer())
      .get('/api/v1/tenants?page=2&limit=5')
      .set('Authorization', `Bearer ${token}`)
      .expect(200)
      .expect(({ body }) => {
        expect(body.meta).toEqual({
          page: 2,
          limit: 5,
          total: 0,
          totalPages: 0,
        });
      });
    expect(tenantQueryService.list).toHaveBeenCalledWith(
      expect.objectContaining({ page: 2, limit: 5 }),
    );

    await request(app.getHttpServer())
      .get(`/api/v1/tenants/${tenantId}`)
      .set('Authorization', `Bearer ${token}`)
      .expect(200)
      .expect(({ body }) => {
        expect(body.id).toBe(tenantId);
      });
    expect(tenantsService.get).toHaveBeenCalledWith(tenantId);
  });

  it('returns provisioning status for the authorized tenant', async () => {
    const token = jwtService.sign({
      sub: 'admin-id',
      sid: 'active-session',
    });
    const tenantId = '11111111-1111-4111-8111-111111111111';
    tenantQueryService.getProvisioning.mockResolvedValueOnce({
      tenantId,
      jobs: [],
    });

    await request(app.getHttpServer())
      .get(`/api/v1/tenants/${tenantId}/provisioning`)
      .set('Authorization', `Bearer ${token}`)
      .expect(200)
      .expect(({ body }) => {
        expect(body).toEqual({ tenantId, jobs: [] });
      });
  });
});
