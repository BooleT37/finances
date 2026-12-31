import { Checkbox } from '@mantine/core';
import { notifications } from '@mantine/notifications';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { useTranslation } from 'react-i18next';

import { getUpdateSubscriptionYearForecastMutationOptions } from '~/features/yearlyBudgeting/queries';
import type { YearForecast } from '~/features/yearlyBudgeting/schema';

interface Props {
  year: number;
  name: string;
  forecast: YearForecast;
}

export function IncludeSubscriptionCheckbox({ year, name, forecast }: Props) {
  const { t } = useTranslation('yearlyBudgeting');
  const { mutate, isPending, variables } = useMutation({
    ...getUpdateSubscriptionYearForecastMutationOptions(useQueryClient(), year),
    onError: () =>
      notifications.show({ color: 'red', message: t('saveError') }),
  });

  return (
    <Checkbox
      size="xs"
      aria-label={t('includeSubscription', { name })}
      checked={isPending ? variables.isIncluded : forecast.isIncluded}
      onChange={(event) =>
        mutate({ id: forecast.id, isIncluded: event.currentTarget.checked })
      }
    />
  );
}
