import { ThrottlerModule } from '@nestjs/throttler';
import { Module } from '@nestjs/common';

import { AuthModule } from '../auth/auth.module.js';

import { PrismaModule } from '../prisma/prisma.module.js';

import { PassengerController } from './passenger.controller.js';

import { PassengerService } from './passenger.service.js';

@Module({
  imports: [
    AuthModule,
    ThrottlerModule.forRoot([{ ttl: 60000, limit: 120 }]),
    PrismaModule,
  ],
  controllers: [
    PassengerController,
  ],
  providers: [
    PassengerService,
  ],
  exports: [
    PassengerService,
  ],
})
export class PassengerModule {}