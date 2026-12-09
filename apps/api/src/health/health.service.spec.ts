import { Test } from '@nestjs/testing';
import { PrismaService } from '../prisma/prisma.service.js';
import { HealthModule } from './health.module.js';
import { HealthService } from './health.service.js';

describe('HealthService', () => {
  const prisma = { checkConnection: vi.fn<() => Promise<void>>() };

  async function createModule() {
    return Test.createTestingModule({ imports: [HealthModule] })
      .overrideProvider(PrismaService)
      .useValue(prisma)
      .compile();
  }

  beforeEach(() => {
    prisma.checkConnection.mockReset();
  });

  it('reports liveness without querying the database', async () => {
    const module = await createModule();
    expect(module.get(HealthService).getLiveness()).toEqual({
      success: true,
      service: 'ORVIA API',
      status: 'healthy',
    });
    expect(prisma.checkConnection).not.toHaveBeenCalled();
    await module.close();
  });

  it('uses the injected Prisma provider to check the database', async () => {
    const module = await createModule();
    prisma.checkConnection.mockResolvedValueOnce(undefined);

    await expect(
      module.get(HealthService).getDatabaseHealth(),
    ).resolves.toEqual({
      success: true,
      service: 'ORVIA API',
      database: 'connected',
    });
    expect(prisma.checkConnection).toHaveBeenCalledOnce();
    await module.close();
  });

  it('sanitizes failures from the injected Prisma provider', async () => {
    const module = await createModule();
    prisma.checkConnection.mockRejectedValueOnce(
      new Error('private database details'),
    );

    await expect(
      module.get(HealthService).getDatabaseHealth(),
    ).rejects.toMatchObject({
      status: 503,
      response: {
        success: false,
        service: 'ORVIA API',
        database: 'unavailable',
      },
    });
    await module.close();
  });
});
