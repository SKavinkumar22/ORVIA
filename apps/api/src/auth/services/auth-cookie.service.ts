import { Injectable } from '@nestjs/common';

import type {
  CookieOptions,
  Request,
  Response,
} from 'express';

@Injectable()
export class AuthCookieService {
  private readonly cookieName = 'orvia_refresh';

  private getCookieOptions(): CookieOptions {
    return {
      httpOnly: true,
      secure: process.env.NODE_ENV !== 'development',
      sameSite: 'strict',
      path: '/api/auth',
    };
  }

  // SET REFRESH COOKIE

  setRefreshToken(
    response: Response,
    token: string,
    expiresAt: Date,
  ): void {
    response.cookie(
      this.cookieName,
      token,
      {
        ...this.getCookieOptions(),
        expires: expiresAt,
      },
    );
  }

  // READ REFRESH COOKIE

  readRefreshToken(
    request: Request,
  ): string | undefined {
    const cookieHeader = request.headers.cookie;

    if (!cookieHeader) {
      return undefined;
    }

    const matches: string[] = [];

    for (const part of cookieHeader.split(';')) {
      const separator = part.indexOf('=');

      if (separator < 0) {
        continue;
      }

      const name = part.slice(0, separator).trim();

      if (name !== this.cookieName) {
        continue;
      }

      matches.push(
        part.slice(separator + 1).trim(),
      );
    }

    // Reject missing or ambiguous duplicate cookies.

    if (matches.length !== 1) {
      return undefined;
    }

    const token = matches[0];

    if (
      !token ||
      !/^[A-Za-z0-9_-]{86}$/.test(token)
    ) {
      return undefined;
    }

    return token;
  }

  // CLEAR REFRESH COOKIE

  clearRefreshToken(
    response: Response,
  ): void {
    response.clearCookie(
      this.cookieName,
      this.getCookieOptions(),
    );
  }

  getCookieName(): string {
    return this.cookieName;
  }
}