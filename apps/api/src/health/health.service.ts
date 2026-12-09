import { Injectable, ServiceUnavailableException } from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service.js';

const service = 'ORVIA API';

@Injectable()
export class HealthService {
  constructor(private readonly prisma: PrismaService) {}

  getLiveness() {
    return { success: true, service, status: 'healthy' };
  }

  async getDatabaseHealth() {
    try {
      await this.prisma.checkConnection();
    } catch {
      throw new ServiceUnavailableException({
        success: false,
        service,
        database: 'unavailable',
      });
    }

    return { success: true, service, database: 'connected' };
  }
}
