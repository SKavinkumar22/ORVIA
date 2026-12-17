import {
  Body, Controller, Delete, Get, Header, HttpCode, Param, Post, Req,
  UseGuards, UsePipes, ValidationPipe,
} from '@nestjs/common';
import { Throttle, ThrottlerGuard } from '@nestjs/throttler';
import { Roles } from '../auth/decorators/roles.decorator.js';
import { CsrfOriginGuard } from '../auth/guards/csrf-origin.guard.js';
import { JwtAuthGuard } from '../auth/guards/jwt-auth.guard.js';
import { RolesGuard } from '../auth/guards/roles.guard.js';
import type { AuthenticatedRequest } from '../auth/types/authenticated-request.types.js';
import { CancelReservationDto, ConfirmReservationDto, CreateHoldDto, HoldIdDto, ReferenceDto, RescheduleDto, RescheduleTargetDto } from './reservation.dto.js';
import { ReservationService } from './reservation.service.js';

const validation = new ValidationPipe({
  transform: true, whitelist: true, forbidNonWhitelisted: true,
  validationError: { target: false, value: false },
});
const ttl = 60_000;

@Controller('api/reservations')
@UseGuards(JwtAuthGuard, RolesGuard, ThrottlerGuard)
@UsePipes(validation)
@Roles('CUSTOMER')
@Throttle({ default: { ttl, limit: 60 } })
export class ReservationController {
  constructor(private readonly reservations: ReservationService) {}

  @Get('departures/:id/accommodation')
  @Header('Cache-Control', 'no-store')
  availability(@Req() req: AuthenticatedRequest, @Param() {id}: HoldIdDto) {
    return this.reservations.availability(req.auth.userId, id);
  }

  @Post('holds')
  @UseGuards(CsrfOriginGuard)
  @Throttle({ default: { ttl, limit: 16 } })
  hold(@Req() req: AuthenticatedRequest, @Body() body: CreateHoldDto) {
    return this.reservations.hold(req.auth.userId, body);
  }

  @Get('holds/current')
  @Header('Cache-Control', 'no-store')
  current(@Req() req: AuthenticatedRequest) {
    return this.reservations.current(req.auth.userId);
  }

  @Get('holds/:id')
  @Header('Cache-Control', 'no-store')
  preview(@Req() req: AuthenticatedRequest, @Param() {id}: HoldIdDto) {
    return this.reservations.preview(req.auth.userId, id);
  }

  @Delete('holds/:id')
  @UseGuards(CsrfOriginGuard)
  release(@Req() req: AuthenticatedRequest, @Param() {id}: HoldIdDto) {
    return this.reservations.release(req.auth.userId, id);
  }

  @Post('holds/:id/confirm')
  @HttpCode(200)
  @UseGuards(CsrfOriginGuard)
  @Throttle({ default: { ttl, limit: 16 } })
  confirm(@Req() req: AuthenticatedRequest, @Param() {id}: HoldIdDto, @Body() body: ConfirmReservationDto) {
    return this.reservations.confirm(req.auth.userId, id, body);
  }

  @Get()
  @Header('Cache-Control', 'no-store')
  list(@Req() req: AuthenticatedRequest) {
    return this.reservations.list(req.auth.userId);
  }

  @Post(':reference/cancel')
  @HttpCode(200)
  @UseGuards(CsrfOriginGuard)
  cancel(@Req() req: AuthenticatedRequest, @Param() {reference}: ReferenceDto, @Body() body: CancelReservationDto) {
    return this.reservations.cancel(req.auth.userId, reference, body);
  }

  @Post(':reference/reschedule/quote')
  @UseGuards(CsrfOriginGuard)
  @Throttle({ default: { ttl, limit: 12 } })
  quoteReschedule(@Req() req: AuthenticatedRequest, @Param() {reference}: ReferenceDto, @Body() body: RescheduleTargetDto) {
    return this.reservations.rescheduleQuote(req.auth.userId, reference, body);
  }

  @Post(':reference/reschedule')
  @HttpCode(200)
  @UseGuards(CsrfOriginGuard)
  @Throttle({ default: { ttl, limit: 8 } })
  reschedule(@Req() req: AuthenticatedRequest, @Param() {reference}: ReferenceDto, @Body() body: RescheduleDto) {
    return this.reservations.reschedule(req.auth.userId, reference, body);
  }

  @Get(':reference')
  @Header('Cache-Control', 'no-store')
  detail(@Req() req: AuthenticatedRequest, @Param() {reference}: ReferenceDto) {
    return this.reservations.detail(reference, req.auth.userId);
  }
}

@Controller('api/admin/reservations')
@UseGuards(JwtAuthGuard, RolesGuard, ThrottlerGuard)
@UsePipes(validation)
@Roles('ADMIN')
export class ReservationAdminController {
  constructor(private readonly reservations: ReservationService) {}

  @Get()
  @Header('Cache-Control', 'no-store')
  list() { return this.reservations.list(); }

  @Get(':reference')
  @Header('Cache-Control', 'no-store')
  detail(@Param() {reference}: ReferenceDto) { return this.reservations.detail(reference); }
}
