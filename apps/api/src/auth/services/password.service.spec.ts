import { describe, expect, it } from 'vitest';
import { PasswordService } from './password.service.js';

describe('PasswordService', () => {
  const service = new PasswordService();
  const password = 'ORVIA-Test-Password-2026';

  it('should generate an Argon2id password hash', async () => {
    const hash = await service.hash(password);

    expect(hash).toContain('$argon2id$');
    expect(hash).not.toBe(password);
  });

  it('should verify the correct password', async () => {
    const hash = await service.hash(password);

    expect(
      await service.verify(hash, password),
    ).toBe(true);
  });

  it('should reject an incorrect password', async () => {
    const hash = await service.hash(password);

    expect(
      await service.verify(hash, 'incorrect-password'),
    ).toBe(false);
  });

  it('should generate different hashes for the same password', async () => {
    const firstHash = await service.hash(password);
    const secondHash = await service.hash(password);

    expect(firstHash).not.toBe(secondHash);
  });

  it('should verify both independently salted hashes', async () => {
    const firstHash = await service.hash(password);
    const secondHash = await service.hash(password);

    expect(
      await service.verify(firstHash, password),
    ).toBe(true);

    expect(
      await service.verify(secondHash, password),
    ).toBe(true);
  });
});