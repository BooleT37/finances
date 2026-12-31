import { notifications } from '@mantine/notifications';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { useCallback } from 'react';
import { useTranslation } from 'react-i18next';

import {
  getUpdateSubscriptionYearForecastMutationOptions,
  getUpsertYearForecastMutationOptions,
} from '~/features/yearlyBudgeting/queries';

import type { YearlyBudgetingRow } from './buildYearlyBudgetingRows';

export interface YearForecastChanges {
  monthlySum?: string;
  months?: number;
  oneTimeSum?: string;
  comment?: string;
}

export function useSaveYearForecast(year: number) {
  const { t } = useTranslation('yearlyBudgeting');
  const queryClient = useQueryClient();
  const onError = () =>
    notifications.show({ color: 'red', message: t('saveError') });

  const { mutate: saveSubscription } = useMutation({
    ...getUpdateSubscriptionYearForecastMutationOptions(queryClient, year),
    onError,
  });
  const { mutate: saveCategory } = useMutation({
    ...getUpsertYearForecastMutationOptions(queryClient, year),
    onError,
  });

  return useCallback(
    (
      { forecast, forecastKey }: YearlyBudgetingRow,
      changes: YearForecastChanges,
    ) => {
      if (forecast && forecast.subscriptionName !== null) {
        saveSubscription({ id: forecast.id, ...changes });
      } else if (forecastKey) {
        saveCategory({ year, ...forecastKey, ...changes });
      }
    },
    [year, saveSubscription, saveCategory],
  );
}
