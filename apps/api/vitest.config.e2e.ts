import { defineConfig } from 'vitest/config';
import { randomBytes } from 'node:crypto';

export default defineConfig({
  resolve: { tsconfigPaths: true },
  test: {
    globals: true,
    root: './',
    include: ['test/**/*.e2e-spec.ts'],
    env: {
      JWT_ACCESS_SECRET: randomBytes(64).toString('base64'),
      JWT_ACCESS_TTL_SECONDS: '300',
      JWT_REFRESH_TTL_SECONDS: '3600',
      JWT_ISSUER: 'orvia-e2e',
      JWT_AUDIENCE: 'orvia-e2e',
    },
  },
});
