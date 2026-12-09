import { Test, TestingModule } from '@nestjs/testing';
import { INestApplication } from '@nestjs/common';
import request from 'supertest';
import { App } from 'supertest/types.js';
import { AppModule } from './../src/app.module.js';
import { PrismaService } from '../src/prisma/prisma.service.js';

describe('AppController (e2e)', () => {
  let app: INestApplication<App>;
  const prisma = { checkConnection: vi.fn<() => Promise<void>>() };

  beforeEach(async () => {
    prisma.checkConnection.mockReset();
    const moduleFixture: TestingModule = await Test.createTestingModule({
      imports: [AppModule],
    })
      .overrideProvider(PrismaService)
      .useValue(prisma)
      .compile();

    app = moduleFixture.createNestApplication();
    await app.init();
  });

  it('/ (GET)', () => {
    return request(app.getHttpServer())
      .get('/')
      .expect(200)
      .expect('Hello World!');
  });

  it('/api/health (GET)', async () => {
    await request(app.getHttpServer()).get('/api/health').expect(200, {
      success: true,
      service: 'ORVIA API',
      status: 'healthy',
    });
    expect(prisma.checkConnection).not.toHaveBeenCalled();
  });

  it('/api/health/database (GET) returns 200 with a reachable database', async () => {
    prisma.checkConnection.mockResolvedValueOnce(undefined);
    await request(app.getHttpServer()).get('/api/health/database').expect(200, {
      success: true,
      service: 'ORVIA API',
      database: 'connected',
    });
    expect(prisma.checkConnection).toHaveBeenCalledOnce();
  });

  it('/api/health/database (GET) returns a sanitized 503 on failure', async () => {
    prisma.checkConnection.mockRejectedValueOnce(
      new Error('private database details'),
    );
    await request(app.getHttpServer()).get('/api/health/database').expect(503, {
      success: false,
      service: 'ORVIA API',
      database: 'unavailable',
    });
  });

  afterEach(async () => {
    await app.close();
  });
});
