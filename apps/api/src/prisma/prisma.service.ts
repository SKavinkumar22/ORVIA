import {
  Injectable,
  Logger,
  type OnApplicationShutdown,
  type OnModuleInit,
} from '@nestjs/common';
import { PrismaPg } from '@prisma/adapter-pg';
import { PrismaClient } from '../generated/prisma/client.js';

@Injectable()
export class PrismaService
  extends PrismaClient
  implements OnModuleInit, OnApplicationShutdown
{
  private readonly logger = new Logger(PrismaService.name);

  constructor() {
    const connectionString = process.env.DATABASE_URL?.trim();
    if (!connectionString) {
      throw new Error('DATABASE_URL must be configured.');
    }

    super({
      adapter: new PrismaPg({
        connectionString,
        connectionTimeoutMillis: 5000,
        options: '-c timezone=UTC',
      }),
    });
  }

  async onModuleInit(): Promise<void> {
    try {
      await this.$connect();
      await this.checkConnection();
    } catch {
      await this.onApplicationShutdown();
      this.logger.error('Database connection failed during startup.');
      throw new Error('Database connection failed during startup.');
    }
  }

  async onApplicationShutdown(): Promise<void> {
    try {
      await this.$disconnect();
    } catch {
      this.logger.error('Database disconnect failed.');
    }
  }

  async checkConnection(): Promise<void> {
    await this.$queryRaw`SELECT 1`;
  }
}
