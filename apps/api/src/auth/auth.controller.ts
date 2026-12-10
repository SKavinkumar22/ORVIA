import { Optional } from '@nestjs/common';
import { AccountSecurityService } from './services/account-security.service.js';

import {
  Body,
  Controller,
  Delete,
  Get,
  Header,
  HttpCode,
  HttpStatus,
  Param,
  ParseUUIDPipe,
  Post,
  Req,
  Res,
  UnauthorizedException,
  UseGuards,
  UsePipes,
  ValidationPipe,
} from '@nestjs/common';

import {
  Throttle,
  ThrottlerGuard,
} from '@nestjs/throttler';

import type {
  Request,
  Response,
} from 'express';

import { AuthService } from './auth.service.js';
import { RegisterDto } from './dto/register.dto.js';
import { LoginDto } from './dto/login.dto.js';

import { SessionService } from './services/session.service.js';
import { AuthCookieService } from './services/auth-cookie.service.js';
import { RefreshTokenService } from './services/refresh-token.service.js';
import { SessionRevocationService } from './services/session-revocation.service.js';
import { SessionManagementService } from './services/session-management.service.js';

import { CsrfOriginGuard } from './guards/csrf-origin.guard.js';
import { JwtAuthGuard } from './guards/jwt-auth.guard.js';

import type {
  AuthenticatedRequest,
} from './types/authenticated-request.types.js';

@Controller('api/auth')
@UseGuards(ThrottlerGuard)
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
export class AuthController {
  constructor(
    private readonly authService: AuthService,
    private readonly sessionService: SessionService,
    private readonly authCookieService: AuthCookieService,
    private readonly refreshTokenService: RefreshTokenService,
    private readonly sessionRevocationService: SessionRevocationService,
    private readonly sessionManagementService: SessionManagementService,
    @Optional()
    private readonly accountSecurityService?: AccountSecurityService,
  ) {}

  private getContext(request: Request) {
    const ipAddress = request.ip;
    const userAgent = request.get('user-agent');

    return {
      ...(ipAddress ? { ipAddress } : {}),
      ...(userAgent ? { userAgent } : {}),
    };
  }

  // REGISTRATION

  @Post('register')
  @HttpCode(HttpStatus.CREATED)
  @Throttle({
    default: {
      limit: 10,
      ttl: 60000,
    },
  })
  async register(@Body() dto: RegisterDto) {
    const result = await this.authService.register(dto);

    if (this.accountSecurityService) {
      await this.accountSecurityService.requestVerification(
        dto.email,
      );
    }

    return result;
  }

  // LOGIN

  @Post('login')
  @HttpCode(HttpStatus.OK)
  @Header('Cache-Control', 'no-store')
  @UseGuards(CsrfOriginGuard)
  @Throttle({
    default: {
      limit: 5,
      ttl: 60000,
    },
  })
  async login(
    @Body() dto: LoginDto,
    @Req() request: Request,
    @Res({ passthrough: true }) response: Response,
  ) {
    const credentials =
      await this.authService.login(dto);

    const session =
      await this.sessionService.createSession({
        userId: credentials.userId,
        expectedPasswordHash:
          credentials.expectedPasswordHash,
        context: this.getContext(request),
      });

    this.authCookieService.setRefreshToken(
      response,
      session.refreshToken,
      session.refreshExpiresAt,
    );

    return {
      success: true,
      authenticated: true,
      message: 'Login successful.',
      accessToken: session.accessToken,
      tokenType: 'Bearer',
      expiresIn: session.accessExpiresIn,
    };
  }

  // REFRESH

  @Post('refresh')
  @HttpCode(HttpStatus.OK)
  @Header('Cache-Control', 'no-store')
  @UseGuards(CsrfOriginGuard)
  @Throttle({
    default: {
      limit: 10,
      ttl: 60000,
    },
  })
  async refresh(
    @Req() request: Request,
    @Res({ passthrough: true }) response: Response,
  ) {
    const rawToken =
      this.authCookieService.readRefreshToken(request);

    if (!rawToken) {
      this.authCookieService.clearRefreshToken(response);

      throw new UnauthorizedException(
        'Invalid or expired refresh token.',
      );
    }

    try {
      const session =
        await this.refreshTokenService.rotate(
          rawToken,
          this.getContext(request),
        );

      this.authCookieService.setRefreshToken(
        response,
        session.refreshToken,
        session.refreshExpiresAt,
      );

      return {
        success: true,
        authenticated: true,
        message: 'Session refreshed successfully.',
        accessToken: session.accessToken,
        tokenType: 'Bearer',
        expiresIn: session.accessExpiresIn,
      };
    } catch (error) {
      if (error instanceof UnauthorizedException) {
        this.authCookieService.clearRefreshToken(response);
      }

      throw error;
    }
  }

  // LOGOUT CURRENT DEVICE

  @Post('logout')
  @HttpCode(HttpStatus.OK)
  @Header('Cache-Control', 'no-store')
  @UseGuards(CsrfOriginGuard)
  async logout(
    @Req() request: Request,
    @Res({ passthrough: true }) response: Response,
  ) {
    const rawToken =
      this.authCookieService.readRefreshToken(request);

    if (rawToken) {
      await this.sessionRevocationService.logout(
        rawToken,
        this.getContext(request),
      );
    }

    this.authCookieService.clearRefreshToken(response);

    return {
      success: true,
      message: 'Logged out successfully.',
    };
  }

  // CURRENT PASSENGER PROFILE

  @Get('me')
  @Header('Cache-Control', 'no-store')
  @UseGuards(JwtAuthGuard)
  async me(
    @Req() request: AuthenticatedRequest,
  ) {
    return this.sessionManagementService.getProfile(
      request.auth.userId,
    );
  }

  // ACTIVE SESSIONS

  @Get('sessions')
  @Header('Cache-Control', 'no-store')
  @UseGuards(JwtAuthGuard)
  async sessions(
    @Req() request: AuthenticatedRequest,
  ) {
    return this.sessionManagementService.listSessions(
      request.auth.userId,
      request.auth.sessionId,
    );
  }

  // LOGOUT ALL DEVICES

  @Post('logout-all')
  @HttpCode(HttpStatus.OK)
  @Header('Cache-Control', 'no-store')
  @UseGuards(CsrfOriginGuard, JwtAuthGuard)
  async logoutAll(
    @Req() request: AuthenticatedRequest,
    @Res({ passthrough: true }) response: Response,
  ) {
    const result =
      await this.sessionManagementService.logoutAll(
        request.auth.userId,
        this.getContext(request),
      );

    this.authCookieService.clearRefreshToken(response);

    return result;
  }

  // REVOKE INDIVIDUAL SESSION FAMILY

  @Delete('sessions/:id')
  @Header('Cache-Control', 'no-store')
  @UseGuards(CsrfOriginGuard, JwtAuthGuard)
  async revokeSession(
    @Param('id', new ParseUUIDPipe()) id: string,
    @Req() request: AuthenticatedRequest,
    @Res({ passthrough: true }) response: Response,
  ) {
    const result =
      await this.sessionManagementService.revokeSession(
        request.auth.userId,
        id,
        this.getContext(request),
      );

    if (id === request.auth.sessionId) {
      this.authCookieService.clearRefreshToken(response);
    }

    return result;
  }
}