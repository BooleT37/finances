import { Button, Checkbox, Group, NumberInput, Stack } from '@mantine/core';
import { useForm } from '@mantine/form';
import { modals } from '@mantine/modals';
import { useMolecule } from 'bunshi/react';
import dayjs from 'dayjs';
import Decimal from 'decimal.js';
import { useSetAtom } from 'jotai';
import { useCallback } from 'react';
import { useTranslation } from 'react-i18next';

import { DatePickerWithTodayInput } from '~/shared/components/DatePickerWithTodayInput';
import { DATE_FORMAT, ISO_DATE_FORMAT } from '~/shared/constants';
import { getToday } from '~/shared/utils/today';

import {
  useSetSubscriptionPriceFrom,
  useUpdateSubscription,
} from '../../queries';
import {
  type Subscription,
  subscriptionSchema,
  type SubscriptionWire,
} from '../../schema';
import { SubscriptionSidebarMolecule } from '../SubscriptionSidebar/subscriptionSidebarMolecule';

interface ChangePriceFormValues {
  cost: string;
  keepOldPrice: boolean;
  from: string;
}

interface Props {
  subscription: Subscription;
}

function ChangeSubscriptionPriceModal({ subscription }: Props) {
  const { t } = useTranslation('subscriptions');
  const setPriceFrom = useSetSubscriptionPriceFrom();
  const updateSubscription = useUpdateSubscription();
  const { syncPriceHistoryToFormAtom } = useMolecule(
    SubscriptionSidebarMolecule,
  );
  const syncPriceHistoryToForm = useSetAtom(syncPriceHistoryToFormAtom);

  const lastChange =
    subscription.priceHistory.at(-1)?.untilDate ?? subscription.firstDate;
  const earliestFrom = lastChange.add(1, 'day');

  const form = useForm<ChangePriceFormValues>({
    initialValues: {
      cost: subscription.cost.abs().toString(),
      keepOldPrice: true,
      from: dayjs.max(getToday(), earliestFrom).format(ISO_DATE_FORMAT),
    },
    validate: {
      cost: (value) =>
        value.trim().length === 0 || isNaN(Number(value))
          ? t('form.errors.priceRequired')
          : null,
      from: (value, values) =>
        values.keepOldPrice && dayjs(value).isBefore(earliestFrom, 'day')
          ? t('changePrice.fromAfter', {
              date: lastChange.format(DATE_FORMAT),
            })
          : null,
    },
  });

  const isPriceUnchanged =
    form.values.cost.trim() !== '' &&
    !isNaN(Number(form.values.cost)) &&
    new Decimal(form.values.cost).eq(subscription.cost.abs());

  const handleSubmit = form.onSubmit((values) => {
    const onSuccess = (saved: SubscriptionWire) => {
      syncPriceHistoryToForm(subscriptionSchema.decode(saved));
      modals.closeAll();
    };
    if (values.keepOldPrice) {
      setPriceFrom.mutate(
        { id: subscription.id, cost: values.cost, from: values.from },
        { onSuccess },
      );
      return;
    }
    updateSubscription.mutate(
      {
        id: subscription.id,
        name: subscription.name,
        cost: values.cost,
        period: subscription.period,
        firstDate: subscription.firstDate.format(ISO_DATE_FORMAT),
        active: subscription.active,
        categoryId: subscription.categoryId,
        subcategoryId: subscription.subcategoryId,
        sourceId: subscription.sourceId,
      },
      { onSuccess },
    );
  });

  return (
    <form onSubmit={handleSubmit} noValidate>
      <Stack gap="sm">
        <NumberInput
          label={t('changePrice.newPrice')}
          required
          data-autofocus
          decimalScale={2}
          min={0}
          value={form.values.cost}
          onChange={(value) => form.setFieldValue('cost', String(value))}
          error={form.errors.cost}
        />

        <Checkbox
          label={t('changePrice.keepOldPrice')}
          {...form.getInputProps('keepOldPrice', { type: 'checkbox' })}
        />

        {form.values.keepOldPrice && (
          <DatePickerWithTodayInput
            label={t('changePrice.from')}
            required
            valueFormat={DATE_FORMAT}
            minDate={earliestFrom.format(ISO_DATE_FORMAT)}
            value={form.values.from}
            onChange={(value) => {
              if (value !== null) {
                form.setFieldValue('from', value);
              }
            }}
            error={form.errors.from}
          />
        )}

        <Group justify="flex-end" mt="sm">
          <Button variant="default" onClick={() => modals.closeAll()}>
            {t('changePrice.cancel')}
          </Button>
          <Button
            type="submit"
            disabled={isPriceUnchanged}
            loading={setPriceFrom.isPending || updateSubscription.isPending}
          >
            {t('changePrice.save')}
          </Button>
        </Group>
      </Stack>
    </form>
  );
}

export function useOpenChangeSubscriptionPriceModal() {
  const { t } = useTranslation('subscriptions');
  return useCallback(
    (subscription: Subscription) =>
      modals.open({
        title: t('changePrice.title'),
        children: <ChangeSubscriptionPriceModal subscription={subscription} />,
      }),
    [t],
  );
}
