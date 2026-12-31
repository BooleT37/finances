import { Box, Button, Tooltip } from '@mantine/core';
import { openConfirmModal } from '@mantine/modals';
import { notifications } from '@mantine/notifications';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import type { ReactNode } from 'react';
import { useTranslation } from 'react-i18next';

import { getStartYearForecastsMutationOptions } from '~/features/yearlyBudgeting/queries';
import { MONTH_NAME_FORMAT } from '~/shared/constants';
import { getToday } from '~/shared/utils/today';

interface Props {
  year: number;
  lastYearMissingMonths: number[];
}

function useStartPlan(year: number) {
  const { t } = useTranslation('yearlyBudgeting');
  const { mutate, isPending } = useMutation(
    getStartYearForecastsMutationOptions(useQueryClient(), year),
  );

  return {
    isPending,
    startPlan: () =>
      mutate(undefined, {
        onError: () =>
          notifications.show({ color: 'red', message: t('start.error') }),
      }),
  };
}

function MissingMonthsTooltip({
  year,
  lastYearMissingMonths,
  children,
}: Props & { children: ReactNode }) {
  const { t, i18n } = useTranslation('yearlyBudgeting');

  return (
    <Tooltip
      disabled={lastYearMissingMonths.length === 0}
      multiline
      maw={360}
      label={t('start.missingMonths', {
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
    >
      <Box w="fit-content">{children}</Box>
    </Tooltip>
  );
}

export function StartPlanButton({ year, lastYearMissingMonths }: Props) {
  const { t } = useTranslation('yearlyBudgeting');
  const { startPlan, isPending } = useStartPlan(year);

  return (
    <MissingMonthsTooltip
      year={year}
      lastYearMissingMonths={lastYearMissingMonths}
    >
      <Button
        size="compact-sm"
        disabled={lastYearMissingMonths.length > 0}
        loading={isPending}
        onClick={startPlan}
      >
        {t('start.button', { year })}
      </Button>
    </MissingMonthsTooltip>
  );
}

export function ResetPlanButton({ year, lastYearMissingMonths }: Props) {
  const { t } = useTranslation('yearlyBudgeting');
  const { startPlan, isPending } = useStartPlan(year);

  const confirmReset = () =>
    openConfirmModal({
      title: t('reset.confirmTitle', { year }),
      children: t('reset.confirmMessage', { lastYear: year - 1 }),
      labels: { confirm: t('reset.confirm'), cancel: t('reset.cancel') },
      confirmProps: { color: 'red' },
      onConfirm: startPlan,
    });

  return (
    <MissingMonthsTooltip
      year={year}
      lastYearMissingMonths={lastYearMissingMonths}
    >
      <Button
        variant="default"
        size="compact-sm"
        disabled={lastYearMissingMonths.length > 0}
        loading={isPending}
        onClick={confirmReset}
      >
        {t('reset.button')}
      </Button>
    </MissingMonthsTooltip>
  );
}
