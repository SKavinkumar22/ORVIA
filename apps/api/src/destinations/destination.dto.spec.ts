import { ValidationPipe } from '@nestjs/common';
import { describe, expect, it } from 'vitest';
import { DestinationQueryDto, UpdateDestinationDto } from './destination.dto.js';

const pipe = new ValidationPipe({
  transform: true,
  whitelist: true,
  forbidNonWhitelisted: true,
});

describe('Destination validation', () => {
  it('defaults pagination and keeps false as an explicit filter', async () => {
    await expect(pipe.transform({ featured: 'false' }, {
      type: 'query', metatype: DestinationQueryDto,
    })).resolves.toMatchObject({ page: 1, limit: 20, featured: 'false' });
  });

  it.each([
    { limit: '51' },
    { page: '-1' },
    { category: 'OTHER' },
    { featured: 'yes' },
    { extra: 'value' },
  ])('rejects invalid query parameters', async (query) => {
    await expect(pipe.transform(query, {
      type: 'query', metatype: DestinationQueryDto,
    })).rejects.toMatchObject({ status: 400 });
  });

  it.each([{ featured: null }, { status: 'BOOKABLE' }, { name: 'Unexpected change' }])(
    'rejects invalid catalog mutations',
    async (body) => {
      await expect(pipe.transform(body, {
        type: 'body', metatype: UpdateDestinationDto,
      })).rejects.toMatchObject({ status: 400 });
    },
  );
});
