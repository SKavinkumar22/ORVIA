import { BillingController } from './billing.controller.js';
import { BillingService } from './billing.service.js';
import { Module } from '@nestjs/common';
import { AuthModule } from '../auth/auth.module.js';
import { PrismaModule } from '../prisma/prisma.module.js';
import { CommerceAdminController, CommerceController } from './commerce.controller.js';
import { CommerceService } from './commerce.service.js';
import { RefundService } from './refund.service.js';
import { CommunicationsModule } from '../communications/communications.module.js';

@Module({
  imports: [AuthModule, PrismaModule, CommunicationsModule],
  controllers: [CommerceController, CommerceAdminController, BillingController],
  providers: [CommerceService, BillingService, RefundService],
  exports: [RefundService],
})
export class CommerceModule {}
