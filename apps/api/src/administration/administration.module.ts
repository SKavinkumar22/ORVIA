import { AdministrationManagementController } from './administration-management.controller.js';
import { AdministrationManagementService } from './administration-management.service.js';
import { AdministrationRegisterController } from './administration-register.controller.js';
import { AdministrationRegisterService } from './administration-register.service.js';
import { Module } from '@nestjs/common';
import { AuthModule } from '../auth/auth.module.js';
import { PrismaModule } from '../prisma/prisma.module.js';
import { AdministrationController } from './administration.controller.js';
import { AdministrationService } from './administration.service.js';

@Module({
  imports: [AuthModule, PrismaModule],
  controllers: [AdministrationController, AdministrationRegisterController, AdministrationManagementController],
  providers: [AdministrationService, AdministrationRegisterService, AdministrationManagementService],
})
export class AdministrationModule {}
