import {
  ConflictException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { PrismaService } from '../../../database/prisma.service.js';
import type { BootstrapRequestMetadata } from '../interfaces/bootstrap-result.interface.js';

interface CreateInitialCredentialInput {
  issuer: string;
  subject: string;
  passwordHash: string;
  metadata: BootstrapRequestMetadata;
}

interface PlatformUserCredentialDelegate {
  findUnique(args: {
    where: { platformUserId: string };
    select: { id: true };
  }): Promise<{ id: string } | null>;
  create(args: {
    data: {
      platformUserId: string;
      passwordHash: string;
      passwordChangedAt: Date;
      failedLoginAttempts: number;
      passwordResetRequired: boolean;
    };
  }): Promise<unknown>;
}

interface PlatformAuthEventDelegate {
  create(args: {
    data: {
      actorPlatformUserId: string;
      eventType: 'BOOTSTRAP_COMPLETED';
      outcome: 'SUCCESS';
      sourceIp: string | null;
      userAgent: string | null;
      correlationId: string | null;
      metadata: {
        method: string;
        credentialCreated: boolean;
      };
    };
  }): Promise<unknown>;
}

@Injectable()
export class AdministratorBootstrapRepository {
  constructor(private readonly prisma: PrismaService) {}

  async createInitialCredential(input: CreateInitialCredentialInput) {
    return this.prisma.$transaction(
      async (tx) => {
        // Transaction-scoped lock serializes bootstrap attempts across instances.
        await tx.$queryRaw`
          SELECT pg_advisory_xact_lock(
            hashtextextended('ai-qa-platform:administrator-bootstrap:v1', 0)
          )::text
        `;

        const user = await tx.platformUser.findUnique({
          where: {
            identityIssuer_identitySubject: {
              identityIssuer: input.issuer,
              identitySubject: input.subject,
            },
          },
          select: { id: true, email: true, status: true },
        });

        if (!user) {
          throw new NotFoundException(
            'Seeded platform administrator not found. Run the platform seeder first.',
          );
        }

        if (user.status !== 'ACTIVE') {
          throw new ConflictException(
            'The seeded platform administrator is not active.',
          );
        }

        const credentialDelegate = (
          tx as unknown as {
            platformUserCredential: PlatformUserCredentialDelegate;
          }
        ).platformUserCredential;

        const existing = await credentialDelegate.findUnique({
          where: { platformUserId: user.id },
          select: { id: true },
        });

        if (existing) {
          throw new ConflictException(
            'Administrator bootstrap has already been completed.',
          );
        }

        await credentialDelegate.create({
          data: {
            platformUserId: user.id,
            passwordHash: input.passwordHash,
            passwordChangedAt: new Date(),
            failedLoginAttempts: 0,
            passwordResetRequired: false,
          },
        });

        const authEventDelegate = (
          tx as unknown as { platformAuthEvent: PlatformAuthEventDelegate }
        ).platformAuthEvent;

        await authEventDelegate.create({
          data: {
            actorPlatformUserId: user.id,
            eventType: 'BOOTSTRAP_COMPLETED',
            outcome: 'SUCCESS',
            sourceIp: input.metadata.ipAddress ?? null,
            userAgent: input.metadata.userAgent ?? null,
            correlationId: input.metadata.correlationId ?? null,
            metadata: {
              method: 'one_time_bootstrap',
              credentialCreated: true,
            },
          },
        });

        return {
          success: true,
          message:
            'Platform administrator credentials created. Disable bootstrap now.',
          administrator: {
            id: user.id,
            email: user.email,
          },
        };
      },
      { maxWait: 10_000, timeout: 30_000 },
    );
  }
}
