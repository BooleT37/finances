import { Select } from '@mantine/core';
import { useMolecule } from 'bunshi/react';
import dayjs from 'dayjs';
import { useAtomValue } from 'jotai';
import { useCallback, useMemo } from 'react';
import { useTranslation } from 'react-i18next';

import { useLinkableSubscriptions } from '~/features/subscriptions/facets/availableSubscriptions';
import { getSubscriptionCostAt } from '~/features/subscriptions/utils/priceHistory';

import { TransactionSidebarMolecule } from '../../transactionSidebarMolecule';
import type { TransactionFormType } from '../transactionFormValues';

interface Props {
  form: TransactionFormType;
}

export function SubscriptionField({ form }: Props) {
  const { t } = useTranslation('transactions');

  const { editingIdAtom } = useMolecule(TransactionSidebarMolecule);
  const editingId = useAtomValue(editingIdAtom);

  const activeCategory =
    form.values.transactionType === 'income'
      ? form.values.incomeCategory
      : form.values.expenseCategory;
  const linkableSubscriptions = useLinkableSubscriptions();

  const subscriptionOptions = useMemo(
    () =>
      (linkableSubscriptions ?? [])
        .filter(
          (s) =>
            activeCategory === null ||
            s.subscription.categoryId === Number(activeCategory),
        )
        .filter(
          (s) => s.transactionId === null || s.transactionId === editingId,
        )
        .map((s) => ({
          value: String(s.subscription.id),
          label: s.subscription.name,
        })),
    [linkableSubscriptions, activeCategory, editingId],
  );

  const autofillSubscriptionFields = useCallback(
    (subscriptionId: string) => {
      if (!linkableSubscriptions) {
        return;
      }
      const available = linkableSubscriptions.find(
        (s) => s.subscription.id === Number(subscriptionId),
      );
      if (!available) {
        throw new Error(`Subscription with id ${subscriptionId} not found`);
      }
      const sub = available.subscription;
      if (!form.values.name) {
        form.setFieldValue('name', sub.name);
      }
      if (!form.values.cost) {
        const cost =
          form.values.date === null
            ? available.cost
            : getSubscriptionCostAt(sub, dayjs(form.values.date));
        form.setFieldValue('cost', cost.toString());
      }
      if (form.values.source === null && sub.sourceId !== null) {
        form.setFieldValue('source', String(sub.sourceId));
      }
    },
    [linkableSubscriptions, form],
  );

  if (subscriptionOptions.length === 0) {
    return null;
  }

  return (
    <Select
      label={t('form.subscription')}
      data={subscriptionOptions}
      {...form.getInputProps('subscription')}
      clearable
      onChange={(v) => {
        form.setFieldValue('subscription', v);
        if (v !== null) {
          autofillSubscriptionFields(v);
        }
      }}
    />
  );
}
