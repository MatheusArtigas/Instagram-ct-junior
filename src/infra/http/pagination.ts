import { BadRequestException } from '@nestjs/common';
import { z } from 'zod';

const integerParameter = z
  .string({ error: 'Limit and offset must be non-negative integers' })
  .regex(/^\d+$/, 'Limit and offset must be non-negative integers')
  .transform(Number);
const rangeMessage =
  'Limit must be 1 to 100 and offset must be 0 to 2147483647';
const pageSchema = z.object({
  limit: integerParameter
    .pipe(
      z
        .number({ error: rangeMessage })
        .min(1, rangeMessage)
        .max(100, rangeMessage),
    )
    .optional(),
  offset: integerParameter
    .pipe(z.number({ error: rangeMessage }).max(2_147_483_647, rangeMessage))
    .optional(),
});

export function parsePage(
  limit: unknown,
  offset: unknown,
): { limit: number; offset: number } | undefined {
  if (limit === undefined && offset === undefined) return undefined;
  const parsed = pageSchema.safeParse({ limit, offset });
  if (!parsed.success) {
    throw new BadRequestException(
      parsed.error.issues[0]?.message ?? rangeMessage,
    );
  }
  return { limit: parsed.data.limit ?? 20, offset: parsed.data.offset ?? 0 };
}
