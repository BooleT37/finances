import { z } from 'zod';

import { decimalCodec } from '~/shared/codecs';

export const newYearForecastSchema = z.object({
  categoryId: z.number(),
  subcategoryId: z.number().nullable(),
  subscriptionId: z.number().nullable(),
  /** Set only on subscription rows, also after the subscription is deleted. */
  subscriptionName: z.string().nullable(),
  monthlySum: decimalCodec,
  oneTimeSum: decimalCodec,
});

export type NewYearForecast = z.output<typeof newYearForecastSchema>;
