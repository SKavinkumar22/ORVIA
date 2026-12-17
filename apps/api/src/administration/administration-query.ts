import { BadRequestException } from '@nestjs/common';

export function adminPagination(
  page: unknown,
  limit: unknown,
) {
  function integer(
    value: unknown,
    fallback: number,
    maximum: number,
  ): number {
    if (value === undefined) return fallback;

    if (
      typeof value !== 'string' ||
      !/^[1-9][0-9]*$/.test(value)
    ) {
      throw new BadRequestException(
        'Invalid pagination parameter.',
      );
    }

    const number = Number(value);

    if (
      !Number.isSafeInteger(number) ||
      number > maximum
    ) {
      throw new BadRequestException(
        'Pagination parameter exceeds its limit.',
      );
    }

    return number;
  }

  const currentPage = integer(page, 1, 10000);
  const pageSize = integer(limit, 25, 100);

  return {
    page: currentPage,
    limit: pageSize,
    skip: (currentPage - 1) * pageSize,
  };
}

export function adminDateRange(
  from: unknown,
  to: unknown,
  now = new Date(),
) {
  function parseDate(value: unknown): Date {
    if (
      typeof value !== 'string' ||
      !/^\d{4}-\d{2}-\d{2}$/.test(value)
    ) {
      throw new BadRequestException(
        'Dates must use YYYY-MM-DD.',
      );
    }

    const date = new Date(`${value}T00:00:00.000Z`);

    if (
      !Number.isFinite(date.getTime()) ||
      date.toISOString().slice(0, 10) !== value
    ) {
      throw new BadRequestException('Invalid date.');
    }

    return date;
  }

  const today = new Date(
    now.toISOString().slice(0, 10) + 'T00:00:00.000Z',
  );

  const start =
    from === undefined
      ? new Date(today.getTime() - 29 * 86400000)
      : parseDate(from);

  const lastDay =
    to === undefined ? today : parseDate(to);

  const end = new Date(
    lastDay.getTime() + 86400000,
  );

  const duration = end.getTime() - start.getTime();

  if (
    duration <= 0 ||
    duration > 366 * 86400000
  ) {
    throw new BadRequestException(
      'Date range must be between 1 and 366 days.',
    );
  }

  return {
    start,
    end,
  };
}

export function adminSearch(value: unknown): string {
  if (value === undefined) return '';

  if (
    typeof value !== 'string' ||
    value.length > 100
  ) {
    throw new BadRequestException(
      'Invalid search parameter.',
    );
  }

  return value.trim();
}
