export interface AuthConfig {
  accessSecret: string;
  accessTtlSeconds: number;
  refreshTtlSeconds: number;
  issuer: string;
  audience: string;
}

function required(name: string): string {
  const value = process.env[name]?.trim();

  if (!value) {
    throw new Error(
      `Missing authentication configuration: ${name}`,
    );
  }

  return value;
}

function positiveInteger(name: string): number {
  const value = Number(required(name));

  if (!Number.isSafeInteger(value) || value <= 0) {
    throw new Error(`Invalid configuration: ${name}`);
  }

  return value;
}

export function loadAuthConfig(): AuthConfig {
  const accessSecret = required('JWT_ACCESS_SECRET');

  if (Buffer.from(accessSecret, 'base64').length < 64) {
    throw new Error(
      'JWT access secret must contain at least 64 bytes.',
    );
  }

  return {
    accessSecret,
    accessTtlSeconds: positiveInteger(
      'JWT_ACCESS_TTL_SECONDS',
    ),
    refreshTtlSeconds: positiveInteger(
      'JWT_REFRESH_TTL_SECONDS',
    ),
    issuer: required('JWT_ISSUER'),
    audience: required('JWT_AUDIENCE'),
  };
}