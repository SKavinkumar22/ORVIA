import { BillingController } from './billing.controller.js';
import { BillingService } from './billing.service.js';
import { Module } from '@nestjs/common';
import { AuthModule } from '../auth/auth.module.js';
import { PrismaModule } from '../prisma/prisma.module.js';
import { CommerceController } from './commerce.controller.js';
import { CommerceService } from './commerce.service.js';

@Module({
  imports: [AuthModule, PrismaModule],
  controllers: [CommerceController, BillingController],
  providers: [CommerceService, BillingService],
})
export class CommerceModule {}
