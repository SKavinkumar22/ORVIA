import {
  Body,
  Controller,
  Get,
  Header,
  Param,
  Post,
  Query,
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
import type { AuthenticatedRequest as Request } from '../auth/types/authenticated-request.types.js';
import {
  Assessment,
  Attendance,
  Booking,
  Registration,
  SessionFilter,
  Traveller,
} from './training.dto.js';
import { TrainingService } from './training.service.js';

@Controller('api/training')
@UseGuards(JwtAuthGuard, RolesGuard, ThrottlerGuard)
@Throttle({ default: { ttl: 60000, limit: 90 } })
@UsePipes(
  new ValidationPipe({
    transform: true,
    whitelist: true,
    forbidNonWhitelisted: true,
    validationError: { target: false, value: false },
  }),
)
@Roles('CUSTOMER')
export class TrainingController {
  constructor(private readonly service: TrainingService) {}
  @Get()
  @Header('Cache-Control', 'no-store')
  list(@Req() r: Request) {
    return this.service.list(r.auth.userId);
  }
  @Get(':id')
  @Header('Cache-Control', 'no-store')
  dashboard(@Req() r: Request, @Param() p: Traveller) {
    return this.service.dashboard(p.id, r.auth.userId);
  }
  @Get(':id/sessions')
  @Header('Cache-Control', 'no-store')
  sessions(
    @Req() r: Request,
    @Param() p: Traveller,
    @Query() q: SessionFilter,
  ) {
    return this.service.sessions(p.id, r.auth.userId, q.code);
  }
  @Post(':id/register')
  @UseGuards(CsrfOriginGuard)
  register(@Req() r: Request, @Param() p: Traveller, @Body() b: Registration) {
    return this.service.register(p.id, r.auth.userId, b);
  }
  @Post(':id/cancel')
  @UseGuards(CsrfOriginGuard)
  cancel(@Req() r: Request, @Param() p: Traveller, @Body() b: Booking) {
    return this.service.change(p.id, r.auth.userId, b, 'CANCELLED');
  }
  @Post(':id/attendance')
  @Roles('TRAINER', 'ADMIN')
  @UseGuards(CsrfOriginGuard)
  attendance(@Req() r: Request, @Param() p: Traveller, @Body() b: Attendance) {
    return this.service.change(p.id, r.auth.userId, b, b.state);
  }
  @Post(':id/assessment')
  @Roles('MEDICAL_OFFICER', 'ADMIN')
  @UseGuards(CsrfOriginGuard)
  assessment(@Req() r: Request, @Param() p: Traveller, @Body() b: Assessment) {
    return this.service.assess(p.id, r.auth.userId, b.state);
  }
}
