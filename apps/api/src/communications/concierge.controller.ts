import {
  Body,
  Controller,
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
import { ConciergeQuestionDto } from './concierge.dto.js';
import { ConciergeService } from './concierge.service.js';

@Controller('api/concierge')
@UseGuards(JwtAuthGuard, RolesGuard, ThrottlerGuard)
@UsePipes(new ValidationPipe({
  transform: true,
  whitelist: true,
  forbidNonWhitelisted: true,
  validationError: { target: false, value: false },
}))
@Roles('CUSTOMER')
export class ConciergeController {
  constructor(private readonly concierge: ConciergeService) {}

  @Post()
  @UseGuards(CsrfOriginGuard)
  @Throttle({ default: { ttl: 60_000, limit: 8 } })
  answer(@Req() _req: AuthenticatedRequest, @Body() body: ConciergeQuestionDto) {
    return this.concierge.answer(body.question);
  }
}