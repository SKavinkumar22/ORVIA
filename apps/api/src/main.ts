import { Logger } from '@nestjs/common';
import { NestFactory } from '@nestjs/core';
import type { NestExpressApplication } from '@nestjs/platform-express';
import type { Request, Response, NextFunction } from 'express';
import { existsSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { brevoConfig, usesBrevoMail } from './communications/brevo-mail.js';
import { config } from 'dotenv';
import helmet from 'helmet';
import { AppModule } from './app.module.js';

async function bootstrap() {
  config({ quiet: true });

  const port = Number(process.env.PORT ?? 5001);

  if (!Number.isInteger(port) || port < 1 || port > 65535) {
    Logger.error(
      'PORT must be an integer between 1 and 65535.',
      'Bootstrap',
    );

    process.exitCode = 1;
    return;
  }

  const isProduction = process.env.NODE_ENV === 'production';
  if (isProduction) {
    const origin = new URL(process.env.FRONTEND_URL ?? process.env.RENDER_EXTERNAL_URL ?? '');
    if (origin.protocol !== 'https:' || origin.username || origin.password ||
        origin.pathname !== '/' || origin.search || origin.hash) {
      throw new Error('Production HTTPS frontend origin required.');
    }
    process.env.FRONTEND_URL = origin.origin;
    if (!usesBrevoMail()) throw new Error('Production Brevo transport required.');
    brevoConfig();
  }
  const mailMode = usesBrevoMail() ? 'brevo-https' : process.env.ORVIA_SMTP_MODE;
  Logger.log(
    `Email delivery mode: ${mailMode === 'mailpit' || mailMode === 'brevo' || mailMode === 'brevo-https' ? mailMode : isProduction ? 'configured provider' : 'development defaults or environment'}`,
    'Mail',
  );

  const allowedOrigins = (
    process.env.CORS_ORIGINS ??
    (isProduction
      ? process.env.FRONTEND_URL ?? ''
      : 'http://localhost:5173,http://localhost:4173')
  )
    .split(',')
    .map((origin) => origin.trim())
    .filter(Boolean);

  const app = await NestFactory.create<NestExpressApplication>(AppModule, {
    abortOnError: false,
  });

  // Security headers

  app.use(
    helmet({
      strictTransportSecurity: isProduction ? undefined : false,
    }),
  );

  // Restricted cross-origin access

  app.enableCors({
    origin: allowedOrigins,
    methods: [
      'GET',
      'HEAD',
      'POST',
      'PUT',
      'PATCH',
      'DELETE',
      'OPTIONS',
    ],
    allowedHeaders: [
      'Content-Type',
      'Authorization',
    ],
    credentials: true,
    maxAge: 600,
  });

  if (isProduction) {
    const webRoot = fileURLToPath(new URL('../../web/dist/', import.meta.url));
    const index = join(webRoot, 'index.html');
    if (!existsSync(index) || existsSync(join(webRoot, 'api'))) {
      throw new Error('Production web build is missing or contains API-conflicting paths.');
    }
    app.useStaticAssets(webRoot, { index: false, maxAge: 0 });
    app.use((request: Request, response: Response, next: NextFunction) => {
      const path = request.path;
      if ((request.method === 'GET' || request.method === 'HEAD') &&
          !/^\/api(?:\/|$)/i.test(path) && !path.includes('.') && request.accepts('html')) {
        response.setHeader('Cache-Control', 'no-store');
        response.sendFile(index);
        return;
      }
      next();
    });
  }

  app.enableShutdownHooks();

  try {
    const host = process.env.HOST?.trim() ||
      (isProduction ? '0.0.0.0' : '127.0.0.1');

    await app.listen(port, host);

    Logger.log(
      `ORVIA API listening on port ${port}.`,
      'Bootstrap',
    );

    Logger.log(
      'Helmet security middleware enabled.',
      'Security',
    );

    Logger.log(
      `Allowed CORS origins: ${allowedOrigins.join(', ') || 'None'}`,
      'Security',
    );

  } catch (error) {
    await app.close();

    if (
      error instanceof Error &&
      'code' in error &&
      error.code === 'EADDRINUSE'
    ) {
      Logger.error(
        `Port ${port} is already in use.`,
        'Bootstrap',
      );

      process.exitCode = 1;
      return;
    }

    throw error;
  }
}

await bootstrap().catch(() => {
  Logger.error(
    'ORVIA API failed to start.',
    'Bootstrap',
  );

  process.exitCode = 1;
});
