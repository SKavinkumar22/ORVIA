import { Module } from '@nestjs/common';
import { AuthModule } from '../auth/auth.module.js';
import { PrismaModule } from '../prisma/prisma.module.js';
import { MissionAdminService } from './mission-admin.service.js';
import {
  MissionAdminController,
  MissionsController,
} from './missions.controller.js';
import { MissionsService } from './missions.service.js';

@Module({
  imports: [AuthModule, PrismaModule],
  controllers: [MissionsController, MissionAdminController],
  providers: [MissionsService, MissionAdminService],
})
export class MissionsModule {}
