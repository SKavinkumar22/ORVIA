import { Throttle, ThrottlerGuard } from '@nestjs/throttler';
import {
  Body,
  Controller,
  Get,
  Header,
  Patch,
  Req,
  UseGuards,
  UsePipes,
  ValidationPipe,
} from '@nestjs/common';

import { JwtAuthGuard } from '../auth/guards/jwt-auth.guard.js';

import { RolesGuard } from '../auth/guards/roles.guard.js';

import { CsrfOriginGuard } from '../auth/guards/csrf-origin.guard.js';

import { Roles } from '../auth/decorators/roles.decorator.js';

import type {
  AuthenticatedRequest,
} from '../auth/types/authenticated-request.types.js';

import {
  UpdatePassengerDto,
} from './dto/update-passenger.dto.js';

import {
  PassengerService,
} from './passenger.service.js';

@Controller('api/passengers')
@UseGuards(JwtAuthGuard, RolesGuard, ThrottlerGuard)
@Roles('CUSTOMER')
@UsePipes(
  new ValidationPipe({
    whitelist: true,
    forbidNonWhitelisted: true,
    forbidUnknownValues: true,
    transform: true,
    validationError: {
      target: false,
      value: false,
    },
  }),
)
export class PassengerController {
  constructor(
    private readonly passengers: PassengerService,
  ) {}

  @Get('me')
  @Header('Cache-Control', 'no-store')
  getProfile(
    @Req() request: AuthenticatedRequest,
  ) {
    return this.passengers.getProfile(
      request.auth.userId,
    );
  }

  @Patch('me')
  @Throttle({ default: { limit: 60, ttl: 60000 } })
  @Header('Cache-Control', 'no-store')
  @UseGuards(CsrfOriginGuard)
  updateProfile(
    @Req() request: AuthenticatedRequest,
    @Body() dto: UpdatePassengerDto,
  ) {
    return this.passengers.updateProfile(
      request.auth.userId,
      dto,
    );
  }

  @Get('me/completion')
  @Header('Cache-Control', 'no-store')
  getCompletion(
    @Req() request: AuthenticatedRequest,
  ) {
    return this.passengers.getCompletion(
      request.auth.userId,
    );
  }
}