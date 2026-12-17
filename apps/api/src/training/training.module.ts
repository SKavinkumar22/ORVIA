import { Module } from '@nestjs/common';
import { AuthModule } from '../auth/auth.module.js';
import { PrismaModule } from '../prisma/prisma.module.js';
import { TrainingController } from './training.controller.js';
import { TrainingService } from './training.service.js';
import { CommunicationsModule } from '../communications/communications.module.js';

@Module({
  imports: [AuthModule, PrismaModule, CommunicationsModule],
  controllers: [TrainingController],
  providers: [TrainingService],
})
export class TrainingModule {}
