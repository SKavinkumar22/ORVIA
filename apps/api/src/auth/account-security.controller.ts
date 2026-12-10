import {
  Body,
  Controller,
  Header,
  HttpCode,
  HttpStatus,
  Post,
  UseGuards,
  UsePipes,
  ValidationPipe,
} from '@nestjs/common';

import {
  Throttle,
  ThrottlerGuard,
} from '@nestjs/throttler';

import { CsrfOriginGuard } from './guards/csrf-origin.guard.js';

import {
  EmailRequestDto,
  VerifyEmailDto,
  ResetPasswordDto,
} from './dto/account-security.dto.js';

import { AccountSecurityService } from './services/account-security.service.js';

@Controller('api/auth')
@UseGuards(ThrottlerGuard, CsrfOriginGuard)
@UsePipes(
  new ValidationPipe({
    whitelist: true,
    forbidNonWhitelisted: true,
    transform: true,
    forbidUnknownValues: true,
    validationError: {
      target: false,
      value: false,
    },
  }),
)
export class AccountSecurityController {
  constructor(
    private readonly security: AccountSecurityService,
  ) {}

  @Post('verify-email')
  @Header('Cache-Control', 'no-store')
  @HttpCode(HttpStatus.OK)
  @Throttle({
    default: { limit: 10, ttl: 60000 },
  })
  verifyEmail(@Body() dto: VerifyEmailDto) {
    return this.security.verifyEmail(dto.token);
  }

  @Post('resend-verification')
  @Header('Cache-Control', 'no-store')
  @HttpCode(HttpStatus.OK)
  @Throttle({
    default: { limit: 3, ttl: 60000 },
  })
  resendVerification(
    @Body() dto: EmailRequestDto,
  ) {
    return this.security.requestVerification(dto.email);
  }

  @Post('forgot-password')
  @Header('Cache-Control', 'no-store')
  @HttpCode(HttpStatus.OK)
  @Throttle({
    default: { limit: 3, ttl: 60000 },
  })
  forgotPassword(@Body() dto: EmailRequestDto) {
    return this.security.requestPasswordReset(dto.email);
  }

  @Post('reset-password')
  @Header('Cache-Control', 'no-store')
  @HttpCode(HttpStatus.OK)
  @Throttle({
    default: { limit: 5, ttl: 60000 },
  })
  resetPassword(@Body() dto: ResetPasswordDto) {
    return this.security.resetPassword(
      dto.token,
      dto.password,
    );
  }
}