import { PassengerModule } from './passengers/passenger.module.js';
import { Module } from '@nestjs/common';
import { AppController } from './app.controller.js';
import { AppService } from './app.service.js';
import { HealthModule } from './health/health.module.js';
import { PrismaModule } from './prisma/prisma.module.js';
import { AuthModule } from './auth/auth.module.js';
import { DestinationsModule } from './destinations/destinations.module.js';
import { MissionsModule } from './missions/missions.module.js';

@Module({
  imports: [PassengerModule,
    PrismaModule,
    HealthModule,
    AuthModule,
    DestinationsModule,
    MissionsModule,
  ],

  controllers: [AppController],

  providers: [AppService],
})
export class AppModule {}
