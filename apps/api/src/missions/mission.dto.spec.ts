import { BadRequestException, ValidationPipe } from '@nestjs/common';
import { DepartureDto, MissionQuery } from './mission.dto.js';

const pipe = new ValidationPipe({
  transform: true,
  whitelist: true,
  forbidNonWhitelisted: true,
});

function validate<T>(body: unknown, metatype: new () => T) {
  return pipe.transform(body, { type: 'body', metatype }) as Promise<T>;
}

const departure = {
  departureAt: '2027-06-12T10:00:00Z',
  durationMinutes: 360,
  status: 'SCHEDULED',
  currency: 'USD',
  inventory: [
    { travelClass: 'explorer', capacity: 12, priceMinor: '25000000' },
  ],
  requirements: [],
};

describe('mission catalog validation', () => {
  it('validates UTC departure timestamps and preserves exact minor units', async () => {
    const dto = await validate(departure, DepartureDto);
    expect(dto.inventory[0].priceMinor).toBe('25000000');
    expect(dto.departureAt).toBe('2027-06-12T10:00:00Z');
  });

  it.each([
    { departureAt: '2027-02-31T10:00:00Z' },
    { departureAt: '2027-06-12T10:00:00' },
    { currency: 'ZZZ' },
    { durationMinutes: 0 },
    {
      inventory: [
        { travelClass: 'explorer', capacity: -1, priceMinor: '25000000' },
      ],
    },
    {
      inventory: [
        { travelClass: 'explorer', capacity: 12, priceMinor: '1.01' },
      ],
    },
    { inventory: [...departure.inventory, ...departure.inventory] },
    { inventory: [{ ...departure.inventory[0], allocatedCapacity: 1 }] },
  ])('rejects invalid departure fields %j', async (override) => {
    await expect(
      validate({ ...departure, ...override }, DepartureDto),
    ).rejects.toBeInstanceOf(BadRequestException);
  });

  it('transforms bounded pagination for mission queries', async () => {
    const query = await validate(
      { page: '2', limit: '5', sort: '-name' },
      MissionQuery,
    );
    expect(query).toMatchObject({ page: 2, limit: 5, sort: '-name' });
    await expect(
      validate({ limit: '51' }, MissionQuery),
    ).rejects.toBeInstanceOf(BadRequestException);
  });
});
