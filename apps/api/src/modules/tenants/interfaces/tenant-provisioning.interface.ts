import type { Prisma } from '../../../generated/prisma/client.js';

export const TENANT_PLACEMENT_STRATEGY = Symbol('TENANT_PLACEMENT_STRATEGY');

export const INITIAL_PROVISIONING_STEPS = [
  'CREATE_DATABASE',
  'CREATE_DATABASE_ROLES',
  'INITIALIZE_BUSINESS_SCHEMA',
  'INITIALIZE_AI_SCHEMA',
  'RUN_BUSINESS_MIGRATIONS',
  'RUN_AI_MIGRATIONS',
  'INITIALIZE_STORAGE',
  'VALIDATE_DATABASE',
  'REGISTER_DATABASE_PLACEMENT',
  'ACTIVATE_TENANT',
] as const;

export type TenantProvisioningStepKey =
  (typeof INITIAL_PROVISIONING_STEPS)[number];

export interface DatabaseClusterSelection {
  id: string;
  name: string;
  environment: string;
  provider: string;
  region: string;
}

export interface TenantPlacementStrategy {
  selectCluster(
    transaction: Prisma.TransactionClient,
    environment: string,
  ): Promise<DatabaseClusterSelection>;
}
