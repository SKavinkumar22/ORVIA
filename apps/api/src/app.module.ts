import { AdministrationModule } from './administration/administration.module.js';
import { DepartureModule } from './departure/departure.module.js';
import { CommerceModule } from './commerce/commerce.module.js';
import { TrainingModule } from './training/training.module.js';
import { PassengerModule } from './passengers/passenger.module.js';
import { Module } from '@nestjs/common';
import { AppController } from './app.controller.js';
import { AppService } from './app.service.js';
import { HealthModule } from './health/health.module.js';
import { PrismaModule } from './prisma/prisma.module.js';
import { AuthModule } from './auth/auth.module.js';
import { DestinationsModule } from './destinations/destinations.module.js';
import { MissionsModule } from './missions/missions.module.js';
import { ReservationsModule } from './reservations/reservation.module.js';
import { CommunicationsModule } from './communications/communications.module.js';

@Module({
  imports: [PassengerModule,
    PrismaModule,
    HealthModule,
    AuthModule,
    DestinationsModule,
    MissionsModule,
    ReservationsModule,
    TrainingModule,
    CommerceModule,
    DepartureModule,
    CommunicationsModule,
    AdministrationModule,
  ],

  controllers: [AppController],

  providers: [AppService],
})
export class AppModule {}
