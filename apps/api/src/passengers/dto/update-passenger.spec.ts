import {
  describe,
  expect,
  it,
} from 'vitest';

import { plainToInstance } from 'class-transformer';
import { validate } from 'class-validator';

import {
  UpdatePassengerDto,
} from './update-passenger.dto.js';

async function errors(
  input: Record<string, unknown>,
) {
  const dto = plainToInstance(
    UpdatePassengerDto,
    input,
  );

  return validate(dto, {
    whitelist: true,
    forbidNonWhitelisted: true,
  });
}

describe('Passenger update validation', () => {
  it('accepts a valid name update', async () => {
    expect(
      await errors({ firstName: 'Passenger' }),
    ).toHaveLength(0);
  });

  it('accepts an international phone number', async () => {
    expect(
      await errors({ phone: '+919876543210' }),
    ).toHaveLength(0);
  });

  it('allows clearing optional phone details', async () => {
    expect(
      await errors({ phone: '' }),
    ).toHaveLength(0);
  });

  it('rejects invalid phone numbers', async () => {
    expect(
      await errors({ phone: '1234' }),
    ).not.toHaveLength(0);
  });

  it('rejects blank first names', async () => {
    expect(
      await errors({ firstName: '   ' }),
    ).not.toHaveLength(0);
  });

  it('rejects excessively long names', async () => {
    expect(
      await errors({
        firstName: 'a'.repeat(101),
      }),
    ).not.toHaveLength(0);
  });

  it('rejects null field values', async () => {
    expect(
      await errors({ firstName: null }),
    ).not.toHaveLength(0);
  });

  it('rejects privilege escalation', async () => {
    expect(
      await errors({ role: 'ADMIN' }),
    ).not.toHaveLength(0);
  });

  it('rejects account status modification', async () => {
    expect(
      await errors({ status: 'ACTIVE' }),
    ).not.toHaveLength(0);
  });

  it('rejects email address modification', async () => {
    expect(
      await errors({
        email: 'another@example.com',
      }),
    ).not.toHaveLength(0);
  });

  it('rejects another passenger identifier', async () => {
    expect(
      await errors({ userId: 'another-user' }),
    ).not.toHaveLength(0);
  });

  it('rejects password hash modification', async () => {
    expect(
      await errors({ passwordHash: 'invalid' }),
    ).not.toHaveLength(0);
  });

  it('rejects verification status modification', async () => {
    expect(
      await errors({
        emailVerifiedAt: new Date().toISOString(),
      }),
    ).not.toHaveLength(0);
  });
});