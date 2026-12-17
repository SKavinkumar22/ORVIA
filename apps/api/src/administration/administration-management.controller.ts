import {
  Body,
  Controller,
  Get,
  Header,
  Param,
  Patch,
  Post,
  Req,
  UseGuards,
  UsePipes,
  ValidationPipe,
} from '@nestjs/common';
import {
  Throttle,
  ThrottlerGuard,
} from '@nestjs/throttler';
import { JwtAuthGuard } from '../auth/guards/jwt-auth.guard.js';
import { RolesGuard } from '../auth/guards/roles.guard.js';
import { CsrfOriginGuard } from '../auth/guards/csrf-origin.guard.js';
import { Roles } from '../auth/decorators/roles.decorator.js';
import type { AuthenticatedRequest } from '../auth/types/authenticated-request.types.js';
import {
  PassengerIdDto,
  PassengerStatusDto,
  RevokePassengerSessionsDto,
} from './administration-management.dto.js';
import {
  AdministrationManagementService,
} from './administration-management.service.js';

@Controller('api/admin/passengers')
@UseGuards(
  JwtAuthGuard,
  RolesGuard,
  ThrottlerGuard,
)
@UsePipes(new ValidationPipe({
  transform: true,
  whitelist: true,
  forbidNonWhitelisted: true,
  validationError: {
    target: false,
    value: false,
  },
}))
export class AdministrationManagementController {
  constructor(
    private readonly management:
      AdministrationManagementService,
  ) {}

  @Get(':id')
  @Header('Cache-Control', 'no-store')
  @Roles('ADMIN', 'SUPPORT_AGENT')
  passenger(@Param() params: PassengerIdDto) {
    return this.management.passenger(params.id);
  }

  @Patch(':id/status')
  @Header('Cache-Control', 'no-store')
  @Roles('ADMIN')
  @UseGuards(CsrfOriginGuard)
  @Throttle({
    default: { ttl: 60000, limit: 10 },
  })
  status(
    @Req() request: AuthenticatedRequest,
    @Param() params: PassengerIdDto,
    @Body() body: PassengerStatusDto,
  ) {
    return this.management.changeStatus(
      request.auth.userId,
      params.id,
      body.status,
      body.reason,
    );
  }

  @Post(':id/revoke-sessions')
  @Header('Cache-Control', 'no-store')
  @Roles('ADMIN')
  @UseGuards(CsrfOriginGuard)
  @Throttle({
    default: { ttl: 60000, limit: 10 },
  })
  revoke(
    @Req() request: AuthenticatedRequest,
    @Param() params: PassengerIdDto,
    @Body() body: RevokePassengerSessionsDto,
  ) {
    return this.management.revokeSessions(
      request.auth.userId,
      params.id,
      body.reason,
    );
  }
}
