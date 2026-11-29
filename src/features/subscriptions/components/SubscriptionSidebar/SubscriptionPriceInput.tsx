import {
  Combobox,
  NumberInput,
  type NumberInputProps,
  Select,
} from '@mantine/core';
import { useMemo } from 'react';
import { useTranslation } from 'react-i18next';

import type { SubscriptionFormValues } from './subscriptionFormValues';

interface Props extends NumberInputProps {
  period: SubscriptionFormValues['period'];
  onPeriodChange: (period: SubscriptionFormValues['period']) => void;
}

export function SubscriptionPriceInput({
  period,
  onPeriodChange,
  ...inputProps
}: Props) {
  const { t } = useTranslation('subscriptions');

  const periodOptions = useMemo(
    () => [
      { value: '1', label: t('form.periodMonth') },
      { value: '3', label: t('form.periodQuarter') },
      { value: '6', label: t('form.periodSixMonths') },
      { value: '12', label: t('form.periodYear') },
    ],
    [t],
  );

  return (
    <NumberInput
      label={t('form.price')}
      required
      decimalScale={2}
      {...inputProps}
      rightSectionWidth={110}
      rightSectionPointerEvents="all"
      rightSection={
        <Select
          value={period}
          onChange={(value) =>
            onPeriodChange((value ?? '1') as SubscriptionFormValues['period'])
          }
          data={periodOptions}
          size="xs"
          variant="unstyled"
          leftSection={<Combobox.Chevron size="xs" />}
          leftSectionWidth={28}
          leftSectionPointerEvents="none"
          rightSection={null}
          allowDeselect={false}
          styles={{ input: { textAlign: 'right', paddingRight: 8 } }}
        />
      }
    />
  );
}
