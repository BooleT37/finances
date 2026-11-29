import { ActionIcon, Group, NumberInput, Text, Tooltip } from '@mantine/core';
import { IconTrash } from '@tabler/icons-react';
import dayjs from 'dayjs';
import { useTranslation } from 'react-i18next';

import { DatePickerWithTodayInput } from '~/shared/components/DatePickerWithTodayInput';
import { DATE_FORMAT, ISO_DATE_FORMAT } from '~/shared/constants';

import type { SubscriptionFormType } from './subscriptionFormValues';
import { removeHistoricalPrice } from './SubscriptionPriceHistory.utils';

function SinceLabel() {
  const { t } = useTranslation('subscriptions');
  return (
    <Text size="xs" lh="30px" style={{ flexShrink: 0 }}>
      {t('priceHistory.sinceLabel')}
    </Text>
  );
}

interface PriceFromInputProps {
  form: SubscriptionFormType;
  /** 0 is the first price, which starts at the subscription's first date. */
  periodIndex: number;
  flex?: number;
  w?: number;
}

function PriceFromInput({ form, periodIndex, flex, w }: PriceFromInputProps) {
  const { t } = useTranslation('subscriptions');
  const commonProps = {
    'aria-label': t('priceHistory.fromLabel'),
    size: 'xs',
    flex,
    w,
    valueFormat: DATE_FORMAT,
  } as const;

  if (periodIndex === 0) {
    return (
      <DatePickerWithTodayInput
        {...commonProps}
        value={form.values.firstDate}
        disabled
      />
    );
  }

  const rows = form.values.priceHistory;
  const untilDateIndex = periodIndex - 1;
  const previousFrom =
    untilDateIndex === 0
      ? form.values.firstDate
      : rows[untilDateIndex - 1].untilDate;

  return (
    <DatePickerWithTodayInput
      {...commonProps}
      minDate={
        previousFrom === null
          ? undefined
          : dayjs(previousFrom).add(1, 'day').format(ISO_DATE_FORMAT)
      }
      value={rows[untilDateIndex].untilDate}
      onChange={(value) => {
        if (value === null) {
          return;
        }
        form.setFieldValue(`priceHistory.${untilDateIndex}.untilDate`, value);
        form.validate();
      }}
      error={form.errors[`priceHistory.${untilDateIndex}.untilDate`]}
    />
  );
}

interface HistoricalPriceRowProps {
  form: SubscriptionFormType;
  index: number;
}

export function HistoricalPriceRow({ form, index }: HistoricalPriceRowProps) {
  const { t } = useTranslation('subscriptions');
  const rows = form.values.priceHistory;

  return (
    <Group gap="xs" wrap="nowrap" align="flex-start">
      <SinceLabel />
      <PriceFromInput form={form} periodIndex={index} flex={1} />
      <NumberInput
        aria-label={t('priceHistory.priceLabel')}
        size="xs"
        flex={1}
        decimalScale={2}
        suffix=" €"
        min={0}
        value={rows[index].cost}
        onChange={(value) =>
          form.setFieldValue(`priceHistory.${index}.cost`, String(value))
        }
        error={form.errors[`priceHistory.${index}.cost`]}
      />
      <Tooltip label={t('priceHistory.delete')}>
        <ActionIcon
          variant="subtle"
          color="red"
          size="md"
          aria-label={t('priceHistory.delete')}
          onClick={() => {
            form.setFieldValue(
              'priceHistory',
              removeHistoricalPrice(rows, index),
            );
            form.validate();
          }}
        >
          <IconTrash size={16} />
        </ActionIcon>
      </Tooltip>
    </Group>
  );
}

interface CurrentPriceRowProps {
  form: SubscriptionFormType;
}

export function CurrentPriceRow({ form }: CurrentPriceRowProps) {
  const { t } = useTranslation('subscriptions');

  return (
    <Group gap="xs" wrap="nowrap" align="flex-start">
      <Text size="xs" lh="30px" style={{ flexShrink: 0 }}>
        {t('priceHistory.currentSinceLabel')}
      </Text>
      <PriceFromInput
        form={form}
        periodIndex={form.values.priceHistory.length}
        w={110}
      />
    </Group>
  );
}
