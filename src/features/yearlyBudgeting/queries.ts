import { createQueryKeys } from '@lukemorales/query-key-factory';
import {
  mutationOptions,
  type QueryClient,
  queryOptions,
} from '@tanstack/react-query';

import {
  fetchYearForecasts,
  startYearForecasts,
  updateSubscriptionYearForecast,
  upsertYearForecast,
} from './api';
import {
  type UpdateSubscriptionYearForecastInput,
  type UpsertYearForecastInput,
  yearForecastSchema,
} from './schema';

const yearForecastKeys = createQueryKeys('yearForecasts', {
  byYear: (year: number) => ({ queryKey: [year] }),
});

export const getYearForecastsQueryOptions = (year: number) =>
  queryOptions({
    ...yearForecastKeys.byYear(year),
    queryFn: async () => {
      const rows = await fetchYearForecasts({ data: year });
      return rows.map((f) => yearForecastSchema.decode(f));
    },
  });

export const getStartYearForecastsMutationOptions = (
  queryClient: QueryClient,
  year: number,
) =>
  mutationOptions({
    mutationFn: () => startYearForecasts({ data: year }),
    onSuccess: () =>
      queryClient.invalidateQueries({
        queryKey: getYearForecastsQueryOptions(year).queryKey,
      }),
  });

export const getUpsertYearForecastMutationOptions = (
  queryClient: QueryClient,
  year: number,
) =>
  mutationOptions({
    mutationFn: (input: UpsertYearForecastInput) =>
      upsertYearForecast({ data: input }),
    onSuccess: () =>
      queryClient.invalidateQueries({
        queryKey: getYearForecastsQueryOptions(year).queryKey,
      }),
  });

export const getUpdateSubscriptionYearForecastMutationOptions = (
  queryClient: QueryClient,
  year: number,
) =>
  mutationOptions({
    mutationFn: (input: UpdateSubscriptionYearForecastInput) =>
      updateSubscriptionYearForecast({ data: input }),
    onSuccess: () =>
      queryClient.invalidateQueries({
        queryKey: getYearForecastsQueryOptions(year).queryKey,
      }),
  });
