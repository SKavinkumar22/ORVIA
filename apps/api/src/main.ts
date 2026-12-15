import { Logger } from '@nestjs/common';
import { NestFactory } from '@nestjs/core';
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
  const mailMode = process.env.ORVIA_SMTP_MODE;
  Logger.log(
    `SMTP mode: ${mailMode === 'mailpit' || mailMode === 'brevo' ? mailMode : isProduction ? 'configured provider' : 'development defaults or environment'}`,
    'Mail',
  );

  const allowedOrigins = (
    process.env.CORS_ORIGINS ??
    (isProduction
      ? ''
      : 'http://localhost:5173,http://localhost:4173')
  )
    .split(',')
    .map((origin) => origin.trim())
    .filter(Boolean);

  const app = await NestFactory.create(AppModule, {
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
