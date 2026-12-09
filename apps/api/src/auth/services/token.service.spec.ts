import { JwtService } from '@nestjs/jwt';

import {
  beforeEach,
  afterEach,
  describe,
  expect,
  it,
  vi,
} from 'vitest';

import {
  randomBytes,
  createHash,
} from 'node:crypto';

import { TokenService } from './token.service.js';
import { loadAuthConfig } from '../types/auth.config.js';

describe('TokenService - Security', () => {
  let service: TokenService;
  let jwtService: JwtService;

  const testSecret = randomBytes(64).toString('base64');

  const userId = 'test-passenger-id';
  const sessionId = 'test-session-id';

  beforeEach(() => {
    vi.stubEnv('JWT_ACCESS_SECRET', testSecret);
    vi.stubEnv('JWT_ACCESS_TTL_SECONDS', '900');
    vi.stubEnv('JWT_REFRESH_TTL_SECONDS', '604800');
    vi.stubEnv('JWT_ISSUER', 'orvia-api');
    vi.stubEnv('JWT_AUDIENCE', 'orvia-passengers');

    jwtService = new JwtService();
    service = new TokenService(jwtService);
  });

  afterEach(() => {
    vi.unstubAllEnvs();
  });

  // JWT GENERATION

  // TEST 1
  it('should generate a valid JWT access token', async () => {
    const token = await service.generateAccessToken(
      userId,
      sessionId,
    );

    expect(typeof token).toBe('string');
    expect(token.split('.')).toHaveLength(3);
  });

  // TEST 2
  it('should verify the generated access token', async () => {
    const token = await service.generateAccessToken(
      userId,
      sessionId,
    );

    const payload = await service.verifyAccessToken(token);

    expect(payload.sub).toBe(userId);
    expect(payload.sid).toBe(sessionId);
    expect(payload.type).toBe('access');
    expect(payload.iss).toBe('orvia-api');
    expect(payload.aud).toBe('orvia-passengers');
  });

  // TEST 3
  it('should generate unique access tokens', async () => {
    const first = await service.generateAccessToken(
      userId,
      sessionId,
    );

    const second = await service.generateAccessToken(
      userId,
      sessionId,
    );

    expect(first).not.toBe(second);
  });

  // TEST 4
  it('should configure a 15-minute access token lifetime', async () => {
    const token = await service.generateAccessToken(
      userId,
      sessionId,
    );

    const payload = await service.verifyAccessToken(token);

    expect(payload.exp - payload.iat).toBe(900);
    expect(service.getAccessTokenLifetime()).toBe(900);
  });

  // JWT SECURITY VALIDATION

  // TEST 5
  it('should reject a malformed token', async () => {
    await expect(
      service.verifyAccessToken('invalid-token'),
    ).rejects.toThrow();
  });

  // TEST 6
  it('should reject a tampered signature', async () => {
    const token = await service.generateAccessToken(
      userId,
      sessionId,
    );

    const parts = token.split('.');

    const signature = Buffer.from(
      parts[2]!,
      'base64url',
    );

    signature[0] = signature[0]! ^ 1;

    parts[2] = signature.toString('base64url');

    await expect(
      service.verifyAccessToken(parts.join('.')),
    ).rejects.toThrow();
  });

  // TEST 7
  it('should reject a token signed with another secret', async () => {
    const token = await jwtService.signAsync(
      {
        sub: userId,
        sid: sessionId,
        type: 'access',
        jti: 'test-token',
      },
      {
        secret: randomBytes(64).toString('base64'),
        algorithm: 'HS256',
        expiresIn: 900,
        issuer: 'orvia-api',
        audience: 'orvia-passengers',
      },
    );

    await expect(
      service.verifyAccessToken(token),
    ).rejects.toThrow();
  });

  // TEST 8
  it('should reject an expired access token', async () => {
    const token = await jwtService.signAsync(
      {
        sub: userId,
        sid: sessionId,
        type: 'access',
        jti: 'expired-token',
      },
      {
        secret: testSecret,
        algorithm: 'HS256',
        expiresIn: -60,
        issuer: 'orvia-api',
        audience: 'orvia-passengers',
      },
    );

    await expect(
      service.verifyAccessToken(token),
    ).rejects.toThrow();
  });

  // TEST 9
  it('should reject an incorrect issuer', async () => {
    const token = await jwtService.signAsync(
      {
        sub: userId,
        sid: sessionId,
        type: 'access',
        jti: 'test-token',
      },
      {
        secret: testSecret,
        algorithm: 'HS256',
        expiresIn: 900,
        issuer: 'incorrect-issuer',
        audience: 'orvia-passengers',
      },
    );

    await expect(
      service.verifyAccessToken(token),
    ).rejects.toThrow();
  });

  // TEST 10
  it('should reject an incorrect audience', async () => {
    const token = await jwtService.signAsync(
      {
        sub: userId,
        sid: sessionId,
        type: 'access',
        jti: 'test-token',
      },
      {
        secret: testSecret,
        algorithm: 'HS256',
        expiresIn: 900,
        issuer: 'orvia-api',
        audience: 'incorrect-audience',
      },
    );

    await expect(
      service.verifyAccessToken(token),
    ).rejects.toThrow();
  });

  // TEST 11
  it('should reject an invalid token purpose', async () => {
    const token = await jwtService.signAsync(
      {
        sub: userId,
        sid: sessionId,
        type: 'refresh',
        jti: 'test-token',
      },
      {
        secret: testSecret,
        algorithm: 'HS256',
        expiresIn: 900,
        issuer: 'orvia-api',
        audience: 'orvia-passengers',
      },
    );

    await expect(
      service.verifyAccessToken(token),
    ).rejects.toThrow('Invalid access token payload.');
  });

  // REFRESH TOKEN SECURITY

  // TEST 12
  it('should generate a 64-byte random refresh token', () => {
    const result = service.generateRefreshToken();

    expect(
      Buffer.from(result.token, 'base64url'),
    ).toHaveLength(64);
  });

  // TEST 13
  it('should generate unique refresh tokens', () => {
    const first = service.generateRefreshToken();
    const second = service.generateRefreshToken();

    expect(first.token).not.toBe(second.token);
    expect(first.tokenHash).not.toBe(second.tokenHash);
  });

  // TEST 14
  it('should generate a SHA-256 refresh token hash', () => {
    const result = service.generateRefreshToken();

    expect(result.tokenHash).toMatch(/^[a-f0-9]{64}$/);

    expect(result.tokenHash).toBe(
      createHash('sha256')
        .update(result.token)
        .digest('hex'),
    );
  });

  // TEST 15
  it('should hash refresh tokens consistently', () => {
    const result = service.generateRefreshToken();

    expect(
      service.hashRefreshToken(result.token),
    ).toBe(result.tokenHash);

    expect(result.tokenHash).not.toBe(result.token);
  });

  // TEST 16
  it('should configure a seven-day refresh token lifetime', () => {
    const before = Date.now();

    const result = service.generateRefreshToken();

    const after = Date.now();

    const lifetime = 604800 * 1000;

    expect(result.expiresAt.getTime())
      .toBeGreaterThanOrEqual(before + lifetime);

    expect(result.expiresAt.getTime())
      .toBeLessThanOrEqual(after + lifetime);

    expect(service.getRefreshTokenLifetime()).toBe(604800);
  });

  // CONFIGURATION SECURITY

  // TEST 17
  it('should reject a missing JWT secret', () => {
    vi.stubEnv('JWT_ACCESS_SECRET', '');

    expect(() => loadAuthConfig()).toThrow(
      'Missing authentication configuration',
    );
  });

  // TEST 18
  it('should reject a short JWT secret', () => {
    vi.stubEnv(
      'JWT_ACCESS_SECRET',
      randomBytes(8).toString('base64'),
    );

    expect(() => loadAuthConfig()).toThrow(
      'JWT access secret must contain at least 64 bytes.',
    );
  });

  // TEST 19
  it('should reject an invalid access token lifetime', () => {
    vi.stubEnv('JWT_ACCESS_TTL_SECONDS', '-1');

    expect(() => loadAuthConfig()).toThrow(
      'Invalid configuration',
    );
  });

  // TEST 20
  it('should reject an invalid refresh token lifetime', () => {
    vi.stubEnv('JWT_REFRESH_TTL_SECONDS', 'invalid');

    expect(() => loadAuthConfig()).toThrow(
      'Invalid configuration',
    );
  });
});