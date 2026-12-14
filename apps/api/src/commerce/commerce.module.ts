import { Module } from '@nestjs/common';
import { AuthModule } from '../auth/auth.module.js';
import { PrismaModule } from '../prisma/prisma.module.js';
import { CommerceController } from './commerce.controller.js';
import { CommerceService } from './commerce.service.js';

@Module({
  imports: [AuthModule, PrismaModule],
  controllers: [CommerceController],
  providers: [CommerceService],
})
export class CommerceModule {}
