import { BadRequestException } from '@nestjs/common';

export function parsePage(
  limit: unknown,
  offset: unknown,
): { limit: number; offset: number } | undefined {
  if (limit === undefined && offset === undefined) return undefined;
  const size = limit === undefined ? 20 : parsePageNumber(limit);
  const start = offset === undefined ? 0 : parsePageNumber(offset);
  if (size < 1 || size > 100 || start > 2_147_483_647) {
    throw new BadRequestException(
      'Limit must be 1 to 100 and offset must be 0 to 2147483647',
    );
  }
  return { limit: size, offset: start };
}

function parsePageNumber(value: unknown): number {
  if (typeof value !== 'string' || !/^\d+$/.test(value)) {
    throw new BadRequestException(
      'Limit and offset must be non-negative integers',
    );
  }
  return Number(value);
}
