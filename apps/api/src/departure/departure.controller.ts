import {
  PreferenceInput,
  HospitalityInput,
  HospitalityCancelInput,
  HospitalityStatusInput,
} from './departure.dto.js';
import {
  Body,
  Controller,
  Get,
  Header,
  Param,
  Post,
  Put,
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
import { DepartureService } from './departure.service.js';
import {
  ChecklistInput,
  TravellerParam,
  BaggageInput,
  BoardingReferenceInput,
} from './departure.dto.js';

@Controller('api/departure')
@UseGuards(JwtAuthGuard, RolesGuard, ThrottlerGuard)
@Roles('CUSTOMER')
@Throttle({ default: { ttl: 60000, limit: 60 } })
@UsePipes(new ValidationPipe({
  transform: true,
  whitelist: true,
  forbidNonWhitelisted: true,
  validationError: { target: false, value: false },
}))
export class DepartureController {
  constructor(private readonly departure: DepartureService) {}

  @Get()
  @Header('Cache-Control', 'no-store')
  list(@Req() request: AuthenticatedRequest) {
    return this.departure.list(request.auth.userId);
  }

  @Put(':id/checklist')
  @Header('Cache-Control', 'no-store')
  @UseGuards(CsrfOriginGuard)
  saveChecklist(
    @Req() request: AuthenticatedRequest,
    @Param() params: TravellerParam,
    @Body() input: ChecklistInput,
  ) {
    return this.departure.saveChecklist(
      request.auth.userId,
      params.id,
      input,
    );
  }

  @Post(':id/check-in')
  @Header('Cache-Control', 'no-store')
  @UseGuards(CsrfOriginGuard)
  checkIn(
    @Req() request: AuthenticatedRequest,
    @Param() params: TravellerParam,
  ) {
    return this.departure.checkIn(request.auth.userId, params.id);
  }


  @Put(':id/baggage')
  @Header('Cache-Control', 'no-store')
  @UseGuards(CsrfOriginGuard)
  saveBaggage(
    @Req() request: AuthenticatedRequest,
    @Param() params: TravellerParam,
    @Body() input: BaggageInput,
  ) {
    return this.departure.saveBaggage(
      request.auth.userId,
      params.id,
      input,
    );
  }

  @Post(':id/boarding-pass')
  @Header('Cache-Control', 'no-store')
  @UseGuards(CsrfOriginGuard)
  issueBoardingPass(
    @Req() request: AuthenticatedRequest,
    @Param() params: TravellerParam,
  ) {
    return this.departure.issueBoardingPass(
      request.auth.userId,
      params.id,
    );
  }

  @Get(':id/boarding-pass')
  @Header('Cache-Control', 'no-store')
  getBoardingPass(
    @Req() request: AuthenticatedRequest,
    @Param() params: TravellerParam,
  ) {
    return this.departure.getBoardingPass(
      request.auth.userId,
      params.id,
    );
  }

  @Post('boarding/verify')
  @Header('Cache-Control', 'no-store')
  @Roles('MISSION_MANAGER', 'ADMIN')
  @UseGuards(CsrfOriginGuard)
  verifyBoarding(
    @Req() request: AuthenticatedRequest,
    @Body() input: BoardingReferenceInput,
  ) {
    return this.departure.verifyBoarding(
      request.auth.userId,
      input.reference,
    );
  }

  @Post('boarding/invalidate')
  @Header('Cache-Control', 'no-store')
  @Roles('MISSION_MANAGER', 'ADMIN')
  @UseGuards(CsrfOriginGuard)
  invalidateBoarding(
    @Req() request: AuthenticatedRequest,
    @Body() input: BoardingReferenceInput,
  ) {
    return this.departure.invalidateBoarding(
      request.auth.userId,
      input.reference,
    );
  }


  @Put(':id/preferences')
  @Header('Cache-Control', 'no-store')
  @UseGuards(CsrfOriginGuard)
  savePreferences(
    @Req() request: AuthenticatedRequest,
    @Param() params: TravellerParam,
    @Body() input: PreferenceInput,
  ) {
    return this.departure.savePreferences(
      request.auth.userId,
      params.id,
      input,
    );
  }

  @Post(':id/hospitality')
  @Header('Cache-Control', 'no-store')
  @UseGuards(CsrfOriginGuard)
  requestHospitality(
    @Req() request: AuthenticatedRequest,
    @Param() params: TravellerParam,
    @Body() input: HospitalityInput,
  ) {
    return this.departure.requestHospitality(
      request.auth.userId,
      params.id,
      input,
    );
  }

  @Post(':id/hospitality/cancel')
  @Header('Cache-Control', 'no-store')
  @UseGuards(CsrfOriginGuard)
  cancelHospitality(
    @Req() request: AuthenticatedRequest,
    @Param() params: TravellerParam,
    @Body() input: HospitalityCancelInput,
  ) {
    return this.departure.cancelHospitality(
      request.auth.userId,
      params.id,
      input.id,
    );
  }

  @Get('hospitality/queue')
  @Header('Cache-Control', 'no-store')
  @Roles('MISSION_MANAGER', 'ADMIN')
  hospitalityQueue() {
    return this.departure.hospitalityQueue();
  }

  @Post('hospitality/status')
  @Header('Cache-Control', 'no-store')
  @Roles('MISSION_MANAGER', 'ADMIN')
  @UseGuards(CsrfOriginGuard)
  updateHospitality(
    @Req() request: AuthenticatedRequest,
    @Body() input: HospitalityStatusInput,
  ) {
    return this.departure.updateHospitality(
      request.auth.userId,
      input,
    );
  }
}
