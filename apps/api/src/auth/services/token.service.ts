import { Injectable } from '@nestjs/common';
import { JwtService } from '@nestjs/jwt';

import {
  createHash,
  randomBytes,
  randomUUID,
} from 'node:crypto';

import { loadAuthConfig } from '../types/auth.config.js';

import type {
  AccessTokenPayload,
  VerifiedAccessToken,
  RefreshTokenResult,
} from '../types/token.types.js';

@Injectable()
export class TokenService {
  private readonly config = loadAuthConfig();

  constructor(
    private readonly jwtService: JwtService,
  ) {}

  // GENERATE JWT ACCESS TOKEN

  async generateAccessToken(
    userId: string,
    sessionId: string,
  ): Promise<string> {
    const payload: AccessTokenPayload = {
      sub: userId,
      sid: sessionId,
      type: 'access',
      jti: randomUUID(),
    };

    return this.jwtService.signAsync(payload, {
      secret: this.config.accessSecret,
      algorithm: 'HS256',
      expiresIn: this.config.accessTtlSeconds,
      issuer: this.config.issuer,
      audience: this.config.audience,
    });
  }

  // VERIFY JWT ACCESS TOKEN

  async verifyAccessToken(
    token: string,
  ): Promise<VerifiedAccessToken> {
    const payload =
      await this.jwtService.verifyAsync<VerifiedAccessToken>(
        token,
        {
          secret: this.config.accessSecret,
          algorithms: ['HS256'],
          issuer: this.config.issuer,
          audience: this.config.audience,
          maxAge: this.config.accessTtlSeconds,
        },
      );

    if (
      payload.type !== 'access' ||
      typeof payload.sub !== 'string' ||
      !payload.sub ||
      typeof payload.sid !== 'string' ||
      !payload.sid ||
      typeof payload.jti !== 'string' ||
      !payload.jti ||
      !Number.isSafeInteger(payload.iat) ||
      !Number.isSafeInteger(payload.exp)
    ) {
      throw new Error('Invalid access token payload.');
    }

    return payload;
  }

  // GENERATE SECURE REFRESH TOKEN

  generateRefreshToken(): RefreshTokenResult {
    const token = randomBytes(64).toString('base64url');

    return {
      token,
      tokenHash: this.hashRefreshToken(token),
      expiresAt: new Date(
        Date.now() +
          this.config.refreshTtlSeconds * 1000,
      ),
    };
  }

  // HASH REFRESH TOKEN FOR DATABASE STORAGE

  hashRefreshToken(token: string): string {
    return createHash('sha256')
      .update(token)
      .digest('hex');
  }

  // TOKEN LIFETIME

  getAccessTokenLifetime(): number {
    return this.config.accessTtlSeconds;
  }

  getRefreshTokenLifetime(): number {
    return this.config.refreshTtlSeconds;
  }
}