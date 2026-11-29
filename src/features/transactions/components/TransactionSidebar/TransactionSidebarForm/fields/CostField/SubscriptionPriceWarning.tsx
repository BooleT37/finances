import { Alert, Anchor, Group, Text } from '@mantine/core';
import { useQuery } from '@tanstack/react-query';
import dayjs from 'dayjs';
import Decimal from 'decimal.js';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';

import { getSubscriptionMapQueryOptions } from '~/features/subscriptions/facets/subscriptionMap';
import { costToString } from '~/shared/utils/costToString';
import { getOrThrow } from '~/shared/utils/getOrThrow';

import { getMismatchedSubscriptionCost } from '../../../../../utils/getMismatchedSubscriptionCost';
import { useOpenUpdateSubscriptionPriceModal } from '../../../../UpdateSubscriptionPriceModal/UpdateSubscriptionPriceModal';
import type { TransactionFormType } from '../../transactionFormValues';

const costRegex = /^-?\d+(?:\.\d+)?$/;

interface Props {
  form: TransactionFormType;
}

export function SubscriptionPriceWarning({ form }: Props) {
  const { t } = useTranslation('transactions');
  const { data: subscriptionMap } = useQuery(getSubscriptionMapQueryOptions());
  const openUpdatePriceModal = useOpenUpdateSubscriptionPriceModal();
  const [openedWith] = useState(() => ({
    cost: form.values.cost,
    subscription: form.values.subscription,
  }));

  const { cost, date, subscription: subscriptionId } = form.values;
  const editedHere =
    cost !== openedWith.cost || subscriptionId !== openedWith.subscription;
  if (
    !subscriptionMap ||
    !editedHere ||
    subscriptionId === null ||
    date === null ||
    !costRegex.test(cost)
  ) {
    return null;
  }

  const subscription = getOrThrow(
    subscriptionMap,
    Number(subscriptionId),
    'Subscription',
  );
  const transactionDate = dayjs(date);
  const newCost = new Decimal(cost);
  const subscriptionCost = getMismatchedSubscriptionCost(
    subscription,
    transactionDate,
    newCost,
  );
  if (subscriptionCost === null) {
    return null;
  }

  return (
    <Alert color="yellow" p="xs">
      <Group gap="xs" justify="space-between">
        <Text size="xs">
          {t('subscriptionPrice.warning', {
            price: costToString(subscriptionCost.abs()),
          })}
        </Text>
        <Anchor
          component="button"
          type="button"
          size="xs"
          onClick={() =>
            openUpdatePriceModal({
              subscription,
              date: transactionDate,
              oldCost: subscriptionCost,
              newCost,
            })
          }
        >
          {t('subscriptionPrice.update')}
        </Anchor>
      </Group>
    </Alert>
  );
}
