import { Module } from '@nestjs/common';
import { JwtModule } from '@nestjs/jwt';
import { ThrottlerModule } from '@nestjs/throttler';

import { PrismaModule } from '../prisma/prisma.module.js';

import { AuthController } from './auth.controller.js';
import { AccountSecurityController } from './account-security.controller.js';
import { RoleAccessController } from './role-access.controller.js';

import { AuthService } from './auth.service.js';
import { PasswordService } from './services/password.service.js';
import { TokenService } from './services/token.service.js';
import { SessionService } from './services/session.service.js';
import { AuthCookieService } from './services/auth-cookie.service.js';
import { RefreshTokenService } from './services/refresh-token.service.js';
import { SessionRevocationService } from './services/session-revocation.service.js';
import { SessionManagementService } from './services/session-management.service.js';
import { AccountSecurityService } from './services/account-security.service.js';
import { AuthMailService } from './services/auth-mail.service.js';

import { CsrfOriginGuard } from './guards/csrf-origin.guard.js';
import { JwtAuthGuard } from './guards/jwt-auth.guard.js';
import { RolesGuard } from './guards/roles.guard.js';

const providers = [
  AuthService,
  PasswordService,
  TokenService,
  SessionService,
  AuthCookieService,
  RefreshTokenService,
  SessionRevocationService,
  SessionManagementService,
  AccountSecurityService,
  AuthMailService,
  CsrfOriginGuard,
  JwtAuthGuard,
  RolesGuard,
];

@Module({
  imports: [
    PrismaModule,
    JwtModule.register({}),
    ThrottlerModule.forRoot([
      {
        ttl: 60000,
        limit: 10,
      },
    ]),
  ],

  controllers: [
    AuthController,
    AccountSecurityController,
    RoleAccessController,
  ],

  providers,

  exports: providers,
})
export class AuthModule {}