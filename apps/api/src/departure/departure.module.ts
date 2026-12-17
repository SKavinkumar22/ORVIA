import { Module } from '@nestjs/common';
import { AuthModule } from '../auth/auth.module.js';
import { PrismaModule } from '../prisma/prisma.module.js';
import { DepartureController } from './departure.controller.js';
import { DepartureService } from './departure.service.js';
import { CommunicationsModule } from '../communications/communications.module.js';

@Module({
  imports: [AuthModule, PrismaModule, CommunicationsModule],
  controllers: [DepartureController],
  providers: [DepartureService],
})
export class DepartureModule {}
