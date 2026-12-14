import {
  Body,
  Controller,
  Get,
  Header,
  Post,
  Req,
  UseGuards,
  UsePipes,
  ValidationPipe,
} from '@nestjs/common';
import { Throttle, ThrottlerGuard } from '@nestjs/throttler';
import { Roles } from '../auth/decorators/roles.decorator.js';
import { CsrfOriginGuard } from '../auth/guards/csrf-origin.guard.js';
import { JwtAuthGuard } from '../auth/guards/jwt-auth.guard.js';
import { RolesGuard } from '../auth/guards/roles.guard.js';
import type { AuthenticatedRequest } from '../auth/types/authenticated-request.types.js';
import { BillingService } from './billing.service.js';
import { IsUUID, IsIn, Matches } from 'class-validator';
export class Pay {
  @IsUUID() id!: string;
  @IsUUID('4') requestId!: string;
  @IsIn(['trip', 'order']) kind!: 'trip' | 'order';
  @IsIn(['USD']) currency!: string;
  @Matches(/^[1-9][0-9]{0,18}$/) amount!: string;
  @IsIn([1, 2, 3]) parts!: number;
  @IsIn([1, 2, 3]) sequence!: number;
  @IsIn(['wallet', 'decline']) method!: 'wallet' | 'decline';
}
@Controller('api/billing')
@UseGuards(JwtAuthGuard, RolesGuard, ThrottlerGuard)
@Roles('CUSTOMER')
@UsePipes(
  new ValidationPipe({
    whitelist: true,
    forbidNonWhitelisted: true,
    validationError: { target: false, value: false },
  }),
)
export class BillingController {
  constructor(private readonly billing: BillingService) {}
  @Get()
  @Header('Cache-Control', 'no-store')
  read(@Req() r: AuthenticatedRequest) {
    return this.billing.read(r.auth.userId);
  }
  @Post()
  @UseGuards(CsrfOriginGuard)
  @Throttle({ default: { ttl: 60000, limit: 20 } })
  @Header('Cache-Control', 'no-store')
  pay(@Req() r: AuthenticatedRequest, @Body() body: Pay) {
    return this.billing.pay(r.auth.userId, body);
  }
}
