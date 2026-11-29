import { Button, Group, Stack, Text } from '@mantine/core';
import { modals } from '@mantine/modals';
import type { Dayjs } from 'dayjs';
import type Decimal from 'decimal.js';
import { useCallback } from 'react';
import { Trans, useTranslation } from 'react-i18next';

import { useSetSubscriptionPriceFrom } from '~/features/subscriptions/queries';
import type { Subscription } from '~/features/subscriptions/schema';
import { PriceChange } from '~/shared/components/PriceChange';
import { DATE_FORMAT, ISO_DATE_FORMAT } from '~/shared/constants';

interface UpdateSubscriptionPrice {
  subscription: Subscription;
  date: Dayjs;
  oldCost: Decimal;
  newCost: Decimal;
}

function UpdateSubscriptionPriceModal({
  subscription,
  date,
  oldCost,
  newCost,
}: UpdateSubscriptionPrice) {
  const { t } = useTranslation('transactions');
  const setPriceFrom = useSetSubscriptionPriceFrom();

  return (
    <Stack gap="sm">
      <Text size="sm">
        <Trans
          t={t}
          i18nKey="subscriptionPrice.confirmMessage"
          values={{
            name: subscription.name,
            date: date.format(DATE_FORMAT),
          }}
          components={{
            price: <PriceChange from={oldCost.abs()} to={newCost.abs()} />,
          }}
        />
      </Text>
      <Text size="sm" c="dimmed">
        {t('subscriptionPrice.confirmNote')}
      </Text>
      <Group justify="flex-end" mt="sm">
        <Button variant="default" onClick={() => modals.closeAll()}>
          {t('subscriptionPrice.cancel')}
        </Button>
        <Button
          loading={setPriceFrom.isPending}
          onClick={() =>
            setPriceFrom.mutate(
              {
                id: subscription.id,
                cost: newCost.abs().toString(),
                from: date.format(ISO_DATE_FORMAT),
              },
              { onSuccess: () => modals.closeAll() },
            )
          }
        >
          {t('subscriptionPrice.confirm')}
        </Button>
      </Group>
    </Stack>
  );
}

export function useOpenUpdateSubscriptionPriceModal() {
  const { t } = useTranslation('transactions');
  return useCallback(
    (props: UpdateSubscriptionPrice) =>
      modals.open({
        title: t('subscriptionPrice.confirmTitle'),
        children: <UpdateSubscriptionPriceModal {...props} />,
      }),
    [t],
  );
}
