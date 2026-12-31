import { z } from 'zod';

import { decimalCodec } from '~/shared/codecs';

const monthsSchema = z.number().int().min(1).max(12);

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

export const yearForecastSchema = newYearForecastSchema.extend({
  id: z.number(),
  months: monthsSchema,
  isIncluded: z.boolean(),
  comment: z.string(),
});

export type YearForecast = z.output<typeof yearForecastSchema>;

export const upsertYearForecastSchema = z.object({
  year: z.number(),
  categoryId: z.number(),
  subcategoryId: z.number().nullable(),
  monthlySum: decimalCodec.optional(),
  months: monthsSchema.optional(),
  oneTimeSum: decimalCodec.optional(),
  comment: z.string().optional(),
});

export type UpsertYearForecastInput = z.input<typeof upsertYearForecastSchema>;

export const updateSubscriptionYearForecastSchema = z.object({
  id: z.number(),
  monthlySum: decimalCodec.optional(),
  months: monthsSchema.optional(),
  oneTimeSum: decimalCodec.optional(),
  comment: z.string().optional(),
  isIncluded: z.boolean().optional(),
});

export type UpdateSubscriptionYearForecastInput = z.input<
  typeof updateSubscriptionYearForecastSchema
>;
