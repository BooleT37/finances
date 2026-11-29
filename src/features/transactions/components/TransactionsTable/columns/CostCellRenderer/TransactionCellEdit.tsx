import { useQuery } from '@tanstack/react-query';
import { useMolecule } from 'bunshi/react';
import Decimal from 'decimal.js';
import { useAtomValue, useSetAtom } from 'jotai';
import type { MRT_TableInstance } from 'mantine-react-table-open';
import { useCallback } from 'react';
import { useTranslation } from 'react-i18next';

import { getSubscriptionMapQueryOptions } from '~/features/subscriptions/facets/subscriptionMap';
import { EditableCellInput } from '~/shared/components/EditableCellInput';
import { adaptCost } from '~/shared/utils/adaptCost';
import { getOrThrow } from '~/shared/utils/getOrThrow';
import { costRegex } from '~/shared/utils/table/validation';

import { getMismatchedSubscriptionCost } from '../../../../utils/getMismatchedSubscriptionCost';
import { useOpenSubscriptionPriceMismatchModal } from '../../../SubscriptionPriceMismatchModal/SubscriptionPriceMismatchModal';
import { TransactionSidebarMolecule } from '../../../TransactionSidebar/transactionSidebarMolecule';
import { TransactionInlineEditMolecule } from '../../transactionInlineEditMolecule';
import type {
  CostColValue,
  TransactionTableItem,
} from '../../TransactionsTable.types';

interface TransactionCellEditProps {
  value: CostColValue | null;
  row: TransactionTableItem;
  table: MRT_TableInstance<TransactionTableItem>;
}

export function TransactionCellEdit({
  value: col,
  row,
  table,
}: TransactionCellEditProps) {
  const { t } = useTranslation('transactions');
  const { updateInlineTransactionFieldAtom } = useMolecule(
    TransactionInlineEditMolecule,
  );
  const updateInlineTransactionField = useSetAtom(
    updateInlineTransactionFieldAtom,
  );
  const { transactionsMapAtom } = useMolecule(TransactionSidebarMolecule);
  const { data: transactionsMap } = useAtomValue(transactionsMapAtom);
  const { data: subscriptionMap } = useQuery(getSubscriptionMapQueryOptions());
  const openPriceMismatchModal = useOpenSubscriptionPriceMismatchModal();

  const handleSave = useCallback(
    (value: string) => {
      if (!col) {
        return Promise.resolve(undefined);
      }

      const enteredAbs = new Decimal(value).abs();
      const enteredSigned = adaptCost(enteredAbs, col.isIncome ?? false);
      // The cell shows the tx cost minus its components (see useTransactionTableItems),
      // so editing it means solving back for the total tx cost the API expects.
      const newCost =
        col.costWithComponents !== undefined
          ? enteredSigned.plus(col.costWithComponents.minus(col.cost))
          : enteredSigned;

      const saveTransaction = () =>
        updateInlineTransactionField(row.id, { field: 'cost', value: newCost });

      const transaction = transactionsMap?.[row.id];
      if (
        transaction &&
        transaction.subscriptionId !== null &&
        subscriptionMap
      ) {
        const subscription = getOrThrow(
          subscriptionMap,
          transaction.subscriptionId,
          'Subscription',
        );
        const subscriptionCost = getMismatchedSubscriptionCost(
          subscription,
          transaction.date,
          newCost,
        );
        if (subscriptionCost !== null) {
          openPriceMismatchModal({
            subscription,
            date: transaction.date,
            subscriptionCost,
            newCost,
            saveTransaction,
          });
          return Promise.resolve(undefined);
        }
      }

      // The global error notification middleware already surfaces failures.
      return saveTransaction().catch(() => {});
    },
    [
      col,
      row.id,
      updateInlineTransactionField,
      transactionsMap,
      subscriptionMap,
      openPriceMismatchModal,
    ],
  );

  if (!col) {
    return null;
  }

  return (
    <EditableCellInput
      aria-label={t('columns.cost')}
      initialValue={col.cost.abs().toFixed(2)}
      isValid={(value) => costRegex.test(value)}
      onClose={() => table.setEditingCell(null)}
      onSave={handleSave}
    />
  );
}
