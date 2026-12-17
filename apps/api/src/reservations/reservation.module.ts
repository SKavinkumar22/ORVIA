import { Module } from '@nestjs/common';
import { AuthModule } from '../auth/auth.module.js';
import { PrismaModule } from '../prisma/prisma.module.js';
import { ReservationAdminController, ReservationController } from './reservation.controller.js';
import { ReservationService } from './reservation.service.js';
import { CommerceModule } from '../commerce/commerce.module.js';
import { CommunicationsModule } from '../communications/communications.module.js';

@Module({
  imports: [AuthModule, PrismaModule, CommerceModule, CommunicationsModule],
  controllers: [ReservationController, ReservationAdminController],
  providers: [ReservationService],
})
export class ReservationsModule {}
