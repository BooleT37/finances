import { Button, Group, Text } from '@mantine/core';
import { openConfirmModal } from '@mantine/modals';
import { notifications } from '@mantine/notifications';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { useTranslation } from 'react-i18next';

import { getStartYearForecastsMutationOptions } from '~/features/yearlyBudgeting/queries';
import { MONTH_NAME_FORMAT } from '~/shared/constants';
import { getToday } from '~/shared/utils/today';

interface Props {
  year: number;
  isPlanStarted: boolean;
  lastYearMissingMonths: number[];
}

export function StartPlanningButton({
  year,
  isPlanStarted,
  lastYearMissingMonths,
}: Props) {
  const { t, i18n } = useTranslation('yearlyBudgeting');
  const { mutate, isPending } = useMutation(
    getStartYearForecastsMutationOptions(useQueryClient(), year),
  );

  const start = () =>
    mutate(undefined, {
      onError: () =>
        notifications.show({ color: 'red', message: t('start.error') }),
    });

  const confirmReset = () =>
    openConfirmModal({
      title: t('reset.confirmTitle', { year }),
      children: t('reset.confirmMessage', { lastYear: year - 1 }),
      labels: { confirm: t('reset.confirm'), cancel: t('reset.cancel') },
      confirmProps: { color: 'red' },
      onConfirm: start,
    });

  return (
    <Group gap="sm">
      <Button
        variant={isPlanStarted ? 'default' : 'filled'}
        disabled={lastYearMissingMonths.length > 0}
        loading={isPending}
        onClick={isPlanStarted ? confirmReset : start}
      >
        {isPlanStarted ? t('reset.button') : t('start.button', { year })}
      </Button>
      {lastYearMissingMonths.length > 0 && (
        <Text size="sm" c="dimmed">
          {t('start.missingMonths', {
            lastYear: year - 1,
            months: lastYearMissingMonths
              .map((month) =>
                getToday()
                  .month(month)
                  .locale(i18n.language)
                  .format(MONTH_NAME_FORMAT),
              )
              .join(', '),
          })}
        </Text>
      )}
    </Group>
  );
}
