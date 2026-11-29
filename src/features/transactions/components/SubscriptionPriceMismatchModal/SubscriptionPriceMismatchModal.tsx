import { Button, Group, Stack, Text } from '@mantine/core';
import { modals } from '@mantine/modals';
import type { Dayjs } from 'dayjs';
import type Decimal from 'decimal.js';
import { useCallback, useState } from 'react';
import { Trans, useTranslation } from 'react-i18next';

import { useSetSubscriptionPriceFrom } from '~/features/subscriptions/queries';
import type { Subscription } from '~/features/subscriptions/schema';
import { PriceChange } from '~/shared/components/PriceChange';
import { DATE_FORMAT, ISO_DATE_FORMAT } from '~/shared/constants';

interface SubscriptionPriceMismatch {
  subscription: Subscription;
  date: Dayjs;
  subscriptionCost: Decimal;
  newCost: Decimal;
  saveTransaction: () => Promise<unknown>;
}

function SubscriptionPriceMismatchModal({
  subscription,
  date,
  subscriptionCost,
  newCost,
  saveTransaction,
}: SubscriptionPriceMismatch) {
  const { t } = useTranslation('transactions');
  const setPriceFrom = useSetSubscriptionPriceFrom();
  const [pending, setPending] = useState<'update' | 'keep' | null>(null);

  const keepOldPrice = () => {
    setPending('keep');
    saveTransaction()
      .then(() => modals.closeAll())
      .catch(() => setPending(null));
  };

  const updateSubscription = () => {
    setPending('update');
    saveTransaction()
      .then(() =>
        setPriceFrom.mutate(
          {
            id: subscription.id,
            cost: newCost.abs().toString(),
            from: date.format(ISO_DATE_FORMAT),
          },
          {
            onSuccess: () => modals.closeAll(),
            onError: () => setPending(null),
          },
        ),
      )
      .catch(() => setPending(null));
  };

  return (
    <Stack gap="sm">
      <Text size="sm">
        <Trans
          t={t}
          i18nKey="subscriptionPriceMismatch.message"
          values={{
            name: subscription.name,
            date: date.format(DATE_FORMAT),
          }}
          components={{
            price: (
              <PriceChange from={subscriptionCost.abs()} to={newCost.abs()} />
            ),
          }}
        />
      </Text>
      <Text size="sm" c="dimmed">
        {t('subscriptionPriceMismatch.note')}
      </Text>
      <Group justify="flex-end" gap="xs" mt="sm">
        <Button
          variant="default"
          disabled={pending !== null}
          onClick={() => modals.closeAll()}
        >
          {t('subscriptionPriceMismatch.cancel')}
        </Button>
        <Button
          variant="default"
          loading={pending === 'keep'}
          disabled={pending === 'update'}
          onClick={keepOldPrice}
        >
          {t('subscriptionPriceMismatch.keep')}
        </Button>
        <Button
          loading={pending === 'update'}
          disabled={pending === 'keep'}
          onClick={updateSubscription}
        >
          {t('subscriptionPriceMismatch.update')}
        </Button>
      </Group>
    </Stack>
  );
}

export function useOpenSubscriptionPriceMismatchModal() {
  const { t } = useTranslation('transactions');
  return useCallback(
    (props: SubscriptionPriceMismatch) =>
      modals.open({
        title: t('subscriptionPriceMismatch.title'),
        size: 560,
        children: <SubscriptionPriceMismatchModal {...props} />,
      }),
    [t],
  );
}
