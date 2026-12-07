/**
 * AI QA Platform — Control Plane bootstrap seeder
 *
 * Seeds only platform-wide reference data and the first platform administrator.
 * Tenant-specific roles/permissions are created by the tenant provisioning flow.
 * No tenant, database cluster, placement, secret, or fake identity is created here.
 *
 * Idempotent: safe to execute repeatedly.
 */

import 'dotenv/config';
import { PrismaPg } from '@prisma/adapter-pg';
import { PrismaClient } from '../src/generated/prisma/client.js';

const databaseUrl = process.env.DATABASE_URL;
if (!databaseUrl) {
  throw new Error('DATABASE_URL is required to run the control-plane seeder.');
}

const adapter = new PrismaPg({ connectionString: databaseUrl });
const prisma = new PrismaClient({ adapter });

const permissions = [
  // Tenant lifecycle and organization administration
  ['platform.tenant.read', 'View tenant records and lifecycle state.'],
  ['platform.tenant.create', 'Register new tenants.'],
  ['platform.tenant.update', 'Update tenant metadata.'],
  ['platform.tenant.suspend', 'Suspend or reactivate tenants.'],

  // Global identity and membership administration
  ['platform.identity.read', 'View platform identity records.'],
  ['platform.membership.read', 'View tenant membership records.'],
  ['platform.membership.manage', 'Manage tenant memberships.'],
  ['platform.invitation.manage', 'Create, revoke, and manage tenant invitations.'],

  // Database infrastructure and tenant placement
  ['platform.database_cluster.read', 'View registered database clusters.'],
  ['platform.database_cluster.manage', 'Register and manage database clusters.'],
  ['platform.placement.read', 'View tenant database placements.'],
  ['platform.placement.manage', 'Create or change tenant database placements.'],

  // Provisioning and schema migration orchestration
  ['platform.provisioning.read', 'View tenant provisioning jobs and execution history.'],
  ['platform.provisioning.execute', 'Start tenant provisioning operations.'],
  ['platform.provisioning.retry', 'Retry failed provisioning operations.'],
  ['platform.migration.read', 'View tenant migration runs and attempts.'],
  ['platform.migration.execute', 'Execute approved tenant database migrations.'],

  // Platform governance
  ['platform.rbac.manage', 'Manage platform roles, permissions, and assignments.'],
  ['platform.audit.read', 'Read platform audit records.'],
  ['platform.support_access.request', 'Request time-bound, audited tenant support access.'],
  ['platform.support_access.approve', 'Approve eligible, time-bound tenant support access.'],
  ['platform.settings.manage', 'Manage platform-wide operational settings.'],
] as const;

type PermissionCode = (typeof permissions)[number][0];

const allPermissionCodes = permissions.map(([code]) => code) as PermissionCode[];

const roles: Array<{
  code: string;
  name: string;
  description: string;
  permissionCodes: PermissionCode[];
}> = [
  {
    code: 'platform_super_admin',
    name: 'Platform Super Administrator',
    description: 'Full administrative access to the platform control plane.',
    permissionCodes: allPermissionCodes,
  },
  {
    code: 'platform_operations',
    name: 'Platform Operations',
    description: 'Manages tenant lifecycle, provisioning, database placements, and migrations.',
    permissionCodes: [
      'platform.tenant.read',
      'platform.tenant.create',
      'platform.tenant.update',
      'platform.tenant.suspend',
      'platform.membership.read',
      'platform.invitation.manage',
      'platform.database_cluster.read',
      'platform.placement.read',
      'platform.placement.manage',
      'platform.provisioning.read',
      'platform.provisioning.execute',
      'platform.provisioning.retry',
      'platform.migration.read',
      'platform.migration.execute',
      'platform.audit.read',
    ],
  },
  {
    code: 'platform_support_agent',
    name: 'Platform Support Agent',
    description: 'Can inspect tenant and membership metadata and request controlled support access.',
    permissionCodes: [
      'platform.tenant.read',
      'platform.identity.read',
      'platform.membership.read',
      'platform.provisioning.read',
      'platform.support_access.request',
    ],
  },
  {
    code: 'platform_security_auditor',
    name: 'Platform Security Auditor',
    description: 'Read-only access to platform identity, infrastructure metadata, and audit history.',
    permissionCodes: [
      'platform.tenant.read',
      'platform.identity.read',
      'platform.membership.read',
      'platform.database_cluster.read',
      'platform.placement.read',
      'platform.provisioning.read',
      'platform.migration.read',
      'platform.audit.read',
    ],
  },
];

function getBootstrapAdmin() {
  const identityIssuer = process.env.PLATFORM_ADMIN_IDENTITY_ISSUER?.trim();
  const identitySubject = process.env.PLATFORM_ADMIN_IDENTITY_SUBJECT?.trim();
  const email = process.env.PLATFORM_ADMIN_EMAIL?.trim().toLowerCase();
  const displayName = process.env.PLATFORM_ADMIN_DISPLAY_NAME?.trim();

  const supplied = [identityIssuer, identitySubject, email, displayName].filter(Boolean).length;
  if (supplied === 0) {
    throw new Error(
      'Bootstrap admin details are missing. Set PLATFORM_ADMIN_IDENTITY_ISSUER, ' +
        'PLATFORM_ADMIN_IDENTITY_SUBJECT, PLATFORM_ADMIN_EMAIL, and PLATFORM_ADMIN_DISPLAY_NAME.',
    );
  }
  if (supplied !== 4) {
    throw new Error('All four PLATFORM_ADMIN_* environment variables must be provided.');
  }

  return { identityIssuer: identityIssuer!, identitySubject: identitySubject!, email: email!, displayName: displayName! };
}

async function main() {
  console.info('Starting AI QA Platform control-plane seed...');

  await prisma.$transaction(async (tx) => {
    const permissionRecords = new Map<string, { id: string }>();

    // Create/update the permission catalogue without changing existing permission IDs.
    for (const [code, description] of permissions) {
      const permission = await tx.platformPermission.upsert({
        where: { code },
        create: { code, description },
        update: { description },
        select: { id: true, code: true },
      });
      permissionRecords.set(permission.code, { id: permission.id });
    }

    const roleRecords = new Map<string, { id: string }>();

    // Upsert roles and reconcile their permission mappings to this canonical catalogue.
    for (const roleDefinition of roles) {
      const role = await tx.platformRole.upsert({
        where: { code: roleDefinition.code },
        create: {
          code: roleDefinition.code,
          name: roleDefinition.name,
          description: roleDefinition.description,
        },
        update: {
          name: roleDefinition.name,
          description: roleDefinition.description,
        },
        select: { id: true, code: true },
      });

      roleRecords.set(role.code, { id: role.id });

      const desiredPermissionIds = roleDefinition.permissionCodes.map((code) => {
        const permission = permissionRecords.get(code);
        if (!permission) throw new Error(`Permission ${code} was not seeded.`);
        return permission.id;
      });

      // Remove stale mappings for these seeded roles, then recreate the desired set.
      await tx.platformRolePermission.deleteMany({ where: { platformRoleId: role.id } });
      if (desiredPermissionIds.length > 0) {
        await tx.platformRolePermission.createMany({
          data: desiredPermissionIds.map((platformPermissionId) => ({
            platformRoleId: role.id,
            platformPermissionId,
          })),
          skipDuplicates: true,
        });
      }
    }

    const adminIdentity = getBootstrapAdmin();
    const admin = await tx.platformUser.upsert({
      where: {
        identityIssuer_identitySubject: {
          identityIssuer: adminIdentity.identityIssuer,
          identitySubject: adminIdentity.identitySubject,
        },
      },
      create: {
        ...adminIdentity,
        status: 'ACTIVE',
      },
      update: {
        email: adminIdentity.email,
        displayName: adminIdentity.displayName,
        status: 'ACTIVE',
      },
      select: { id: true, email: true },
    });

    const superAdminRole = roleRecords.get('platform_super_admin');
    if (!superAdminRole) throw new Error('platform_super_admin role was not seeded.');

    // Bootstrap assignment is intentionally not attributed to the same user.
    await tx.platformUserRole.upsert({
      where: {
        platformUserId_platformRoleId: {
          platformUserId: admin.id,
          platformRoleId: superAdminRole.id,
        },
      },
      create: {
        platformUserId: admin.id,
        platformRoleId: superAdminRole.id,
        assignedBy: null,
      },
      update: {},
    });

    console.info('Control-plane seed completed successfully.');
    console.info(`Permissions: ${permissions.length}`);
    console.info(`Platform roles: ${roles.length}`);
    console.info(`Bootstrap administrator: ${admin.email}`);
  }, { maxWait: 10_000, timeout: 30_000 });
}

main()
  .catch((error: unknown) => {
    console.error('Control-plane seed failed:', error);
    process.exitCode = 1;
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
