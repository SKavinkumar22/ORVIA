import { Module } from '@nestjs/common';
import { AuthModule } from '../auth/auth.module.js';
import { PrismaModule } from '../prisma/prisma.module.js';
import { ConciergeController } from './concierge.controller.js';
import { ConciergeService } from './concierge.service.js';
import { CommunicationsService } from './communications.service.js';
import { AdminNotificationsController, NotificationsController } from './communications.controller.js';
import { OutboxWorker } from './outbox.worker.js';
import { NotificationScheduler } from './notification-scheduler.js';

@Module({
  imports: [AuthModule, PrismaModule],
  controllers: [NotificationsController, AdminNotificationsController, ConciergeController],
  providers: [CommunicationsService, ConciergeService, OutboxWorker, NotificationScheduler],
  exports: [CommunicationsService],
})
export class CommunicationsModule {}