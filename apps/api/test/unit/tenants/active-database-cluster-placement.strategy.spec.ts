import { ServiceUnavailableException } from '@nestjs/common';
import type { Prisma } from '../../../src/generated/prisma/client.js';
import { ActiveDatabaseClusterPlacementStrategy } from '../../../src/modules/tenants/services/active-database-cluster-placement.strategy.js';

describe('ActiveDatabaseClusterPlacementStrategy', () => {
  it('chooses the least-reserved eligible cluster under a row lock', async () => {
    const transaction = {
      $queryRaw: vi
        .fn()
        .mockResolvedValueOnce([])
        .mockResolvedValueOnce([
          {
            id: 'cluster-a',
            name: 'cluster-a',
            environment: 'development',
            provider: 'postgres',
            region: 'local',
            connectionBudget: 10,
            reservedConnections: 4n,
          },
          {
            id: 'cluster-b',
            name: 'cluster-b',
            environment: 'development',
            provider: 'postgres',
            region: 'local',
            connectionBudget: 10,
            reservedConnections: 2n,
          },
        ]),
    } as unknown as Prisma.TransactionClient;
    const strategy = new ActiveDatabaseClusterPlacementStrategy();

    await expect(
      strategy.selectCluster(transaction, 'development'),
    ).resolves.toMatchObject({ id: 'cluster-b' });
    expect(transaction.$queryRaw).toHaveBeenCalledTimes(2);
  });

  it('does not allocate when every active cluster is at budget', async () => {
    const transaction = {
      $queryRaw: vi
        .fn()
        .mockResolvedValueOnce([])
        .mockResolvedValueOnce([
          {
            id: 'cluster-a',
            name: 'cluster-a',
            environment: 'development',
            provider: 'postgres',
            region: 'local',
            connectionBudget: 1,
            reservedConnections: 1n,
          },
        ]),
    } as unknown as Prisma.TransactionClient;
    const strategy = new ActiveDatabaseClusterPlacementStrategy();

    await expect(
      strategy.selectCluster(transaction, 'development'),
    ).rejects.toThrow(ServiceUnavailableException);
  });
});
