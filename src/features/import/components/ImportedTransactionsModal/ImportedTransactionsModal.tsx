import {
  Alert,
  Anchor,
  Button,
  Checkbox,
  Group,
  Modal,
  Text,
} from '@mantine/core';
import { useForm } from '@mantine/form';
import { notifications } from '@mantine/notifications';
import { useQuery } from '@tanstack/react-query';
import { Link } from '@tanstack/react-router';
import dayjs, { type Dayjs } from 'dayjs';
import Decimal from 'decimal.js';
import { useAtom, useAtomValue } from 'jotai';
import { useCallback, useMemo, useRef, useState } from 'react';
import { Trans, useTranslation } from 'react-i18next';

import { parseCategorySubcategoryId } from '~/features/categories/categorySubcategoryId';
import type { ImportedTransaction } from '~/features/import/importedTransaction';
import {
  type ImportedTransactionCategoryValue,
  isSubscriptionValue,
  parseSubscriptionValue,
} from '~/features/import/importedTransactionCategoryValue';
import { isSameTransaction } from '~/features/import/isSameTransaction';
import {
  getCategorySuggestionsQueryOptions,
  useImportTransactions,
} from '~/features/import/queries';
import type {
  ImportTransactionItem,
  SubscriptionPriceChange,
} from '~/features/import/schema';
import { getProjectSettingsQueryOptions } from '~/features/projectSettings/queries';
import { getSubscriptionsQueryOptions } from '~/features/subscriptions/queries';
import { getMismatchedSubscriptionCost } from '~/features/subscriptions/utils/priceHistory';
import { getTransactionsQueryOptions } from '~/features/transactions/queries';
import { TextWithTooltipIcon } from '~/shared/components/TextWithTooltipIcon';
import { ISO_DATE_FORMAT } from '~/shared/constants';
import { useIsAdmin } from '~/shared/hooks/useIsAdmin';
import { TableFlash, useFlashTrigger } from '~/shared/hooks/useTableFlash';
import { findByIdOrThrow } from '~/shared/utils/getOrThrow';
import { transactionRowId } from '~/shared/utils/transactionsRowId';
import { selectedYearAtom } from '~/stores/month';

import { categorySuggestionsOffHintHiddenAtom } from './categorySuggestionsOffHintHidden.atom';
import { useOfferedSubscriptions } from './importedTransactionCategoryTree';
import { ImportedTransactionRow } from './ImportedTransactionRow';
import styles from './ImportedTransactionsModal.module.css';
import {
  type SubscriptionPriceUpdate,
  SubscriptionPriceUpdatesModal,
} from './SubscriptionPriceUpdatesModal';
import { usePrefillCategorySuggestions } from './usePrefillCategorySuggestions';

export interface ImportedTransactionRowValues {
  selected: boolean;
  date: Dayjs | null;
  type: string;
  description: string;
  amount: string;
  categorySubcategoryId: ImportedTransactionCategoryValue | null;
  hash: string;
  importedDescription: string;
}

export interface ImportedTransactionFormValues {
  expenses: ImportedTransactionRowValues[];
}

const gridColumns = '24px 2fr 3fr 8fr 100px 4fr';
const gridGap = '8px 12px';

const stickyHeaderRowStyle: React.CSSProperties = {
  gridColumn: '1 / -1',
  position: 'sticky',
  top: 0,
  background: 'var(--mantine-color-body)',
  zIndex: 1,
  paddingBlock: 4,
};

interface Props {
  importedTransactions: ImportedTransaction[];
  sourceId: number;
  fromBank: boolean;
  onClose: () => void;
}

export function ImportedTransactionsModal({
  importedTransactions,
  sourceId,
  fromBank,
  onClose,
}: Props) {
  const { t } = useTranslation('import');
  const isAdmin = useIsAdmin();
  const selectedYear = useAtomValue(selectedYearAtom);
  const previousYear = selectedYear - 1;
  const includesPreviousYear = importedTransactions.some(
    (row) => row.date.year() === previousYear,
  );
  const { data: selectedYearTransactions = [] } = useQuery(
    getTransactionsQueryOptions(selectedYear),
  );
  const { data: previousYearTransactions = [] } = useQuery({
    ...getTransactionsQueryOptions(previousYear),
    enabled: includesPreviousYear,
  });
  const existingTransactions = useMemo(
    () =>
      includesPreviousYear
        ? [...previousYearTransactions, ...selectedYearTransactions]
        : selectedYearTransactions,
    [includesPreviousYear, previousYearTransactions, selectedYearTransactions],
  );
  const { data: subscriptions = [] } = useQuery(getSubscriptionsQueryOptions());
  const importTransactions = useImportTransactions();
  const [pendingImport, setPendingImport] = useState<{
    items: ImportTransactionItem[];
    priceUpdates: SubscriptionPriceUpdate[];
  } | null>(null);
  const triggerFlash = useFlashTrigger(TableFlash.Transactions);

  const isDuplicateFn = useMemo(
    () => (e: ImportedTransaction) =>
      existingTransactions.some((tx) => isSameTransaction(e, tx)),
    [existingTransactions],
  );

  const { initialValues, hasDuplicates } = useMemo(() => {
    const expenses = importedTransactions.map(
      (e): ImportedTransactionRowValues => ({
        selected: !isDuplicateFn(e),
        date: e.date,
        type: e.type,
        description: e.description,
        amount: e.amount.toFixed(2),
        categorySubcategoryId: null,
        hash: e.hash,
        importedDescription: e.description,
      }),
    );
    return {
      initialValues: { expenses },
      hasDuplicates: importedTransactions.some((e) => isDuplicateFn(e)),
    };
  }, [importedTransactions, isDuplicateFn]);

  const form = useForm<ImportedTransactionFormValues>({ initialValues });

  const offeredSubscriptions = useOfferedSubscriptions();
  const { data: projectSettings } = useQuery(getProjectSettingsQueryOptions());
  const categorySuggestionsEnabled =
    projectSettings?.categorySuggestionsEnabled;
  const categorySuggestionsQuery = useQuery({
    ...getCategorySuggestionsQueryOptions({
      sourceId,
      subscriptionIds: offeredSubscriptions?.map((s) => s.id) ?? [],
      importedTransactions,
    }),
    enabled:
      offeredSubscriptions !== undefined && categorySuggestionsEnabled === true,
  });
  const categorySuggestions = useMemo(
    () =>
      categorySuggestionsQuery.data?.map(
        ({ categorySuggestion }) => categorySuggestion,
      ),
    [categorySuggestionsQuery.data],
  );

  usePrefillCategorySuggestions(form, categorySuggestions);

  const scrollContainerRef = useRef<HTMLDivElement>(null);
  const [duplicateAlertHidden, setDuplicateAlertHidden] = useState(false);
  const [
    categorySuggestionsOffHintHidden,
    setCategorySuggestionsOffHintHidden,
  ] = useAtom(categorySuggestionsOffHintHiddenAtom);

  const expenses = form.values.expenses;
  const allSelected = expenses.length > 0 && expenses.every((e) => e.selected);
  const someSelected = expenses.some((e) => e.selected);
  const noneSelected = !someSelected;

  const scrollToFirstError = useCallback((firstErrorIndex: number) => {
    if (!scrollContainerRef.current) {
      return;
    }
    const container = scrollContainerRef.current;
    const rowEl = container.querySelector<HTMLElement>(
      `[data-expense-row="${firstErrorIndex}"]`,
    );
    const targetEl = rowEl?.firstElementChild as HTMLElement | null;
    if (!targetEl) {
      return;
    }
    const containerRect = container.getBoundingClientRect();
    const elRect = targetEl.getBoundingClientRect();
    const stickyHeader = container.querySelector<HTMLElement>(
      '[data-sticky-header]',
    );
    const headerHeight = stickyHeader?.getBoundingClientRect().height ?? 0;
    const visibleTop = containerRect.top + headerHeight;
    const visibleBottom = containerRect.bottom;
    const scrollPadding = 8;
    if (elRect.top < visibleTop) {
      container.scrollTop += elRect.top - visibleTop - scrollPadding;
    } else if (elRect.bottom > visibleBottom) {
      container.scrollTop += elRect.bottom - visibleBottom + scrollPadding;
    }
  }, []);

  const handleToggleAll = () => {
    form.setFieldValue(
      'expenses',
      expenses.map((e) => ({ ...e, selected: !allSelected })),
    );
  };

  const handleSubmit = async (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    const values = form.values;
    const selected = values.expenses.filter((e) => e.selected);

    const invalid = selected.some(
      (e) => !e.date || !e.description || !e.amount || !e.categorySubcategoryId,
    );
    if (invalid) {
      form.setErrors(
        Object.fromEntries(
          values.expenses.flatMap((e, i) => {
            if (!e.selected) {
              return [];
            }
            const errs: [string, string][] = [];
            if (!e.date) {
              errs.push([`expenses.${i}.date`, t('form.errors.dateRequired')]);
            }
            if (!e.description) {
              errs.push([
                `expenses.${i}.description`,
                t('form.errors.categoryRequired'),
              ]);
            }
            if (!e.categorySubcategoryId) {
              errs.push([
                `expenses.${i}.categorySubcategoryId`,
                t('form.errors.categoryRequired'),
              ]);
            }
            return errs;
          }),
        ),
      );

      const firstErrorIndex = values.expenses.findIndex(
        (e) =>
          e.selected && (!e.date || !e.description || !e.categorySubcategoryId),
      );
      if (firstErrorIndex >= 0) {
        scrollToFirstError(firstErrorIndex);
      }

      return;
    }

    const getCategorySuggestionTrace = (index: number) => {
      const traced = categorySuggestionsQuery.data?.[index];
      return traced?.traceId
        ? {
            traceId: traced.traceId,
            suggestedValue: traced.categorySuggestion?.value ?? null,
          }
        : null;
    };

    const items = values.expenses.flatMap((e, index) => {
      if (!e.selected) {
        return [];
      }
      const value = e.categorySubcategoryId!;
      let categoryId: number;
      let subcategoryId: number | null;
      let subscriptionId: number | null = null;
      if (isSubscriptionValue(value)) {
        subscriptionId = parseSubscriptionValue(value);
        const subscription = findByIdOrThrow(
          subscriptions,
          subscriptionId,
          'Subscription',
        );
        categoryId = subscription.categoryId;
        subcategoryId = subscription.subcategoryId;
      } else {
        ({ categoryId, subcategoryId } = parseCategorySubcategoryId(value));
      }
      return [
        {
          name: e.description,
          cost: new Decimal(e.amount).abs().toFixed(2),
          date: e.date!.format(ISO_DATE_FORMAT),
          categoryId,
          subcategoryId,
          subscriptionId,
          importHash: e.hash,
          importedDescription: e.importedDescription,
          categorySuggestionTrace: getCategorySuggestionTrace(index),
        },
      ];
    });

    const priceUpdates = items.flatMap(
      (item, index): SubscriptionPriceUpdate[] => {
        if (item.subscriptionId === null) {
          return [];
        }
        const subscription = findByIdOrThrow(
          subscriptions,
          item.subscriptionId,
          'Subscription',
        );
        const date = dayjs(item.date);
        const newCost = new Decimal(item.cost);
        const oldCost = getMismatchedSubscriptionCost(
          subscription,
          date,
          newCost,
        );
        return oldCost === null
          ? []
          : [
              {
                key: String(index),
                subscriptionId: subscription.id,
                subscriptionName: subscription.name,
                date,
                oldCost,
                newCost,
              },
            ];
      },
    );
    if (priceUpdates.length > 0) {
      setPendingImport({ items, priceUpdates });
      return;
    }

    await runImport(items, []);
  };

  const runImport = async (
    items: ImportTransactionItem[],
    subscriptionPriceChanges: SubscriptionPriceChange[],
  ) => {
    const created = await importTransactions.mutateAsync({
      sourceId,
      fromBank,
      transactions: items,
      subscriptionPriceChanges,
    });
    triggerFlash(created.map((tx) => ({ id: transactionRowId(tx.id) })));
    notifications.show({
      color: 'green',
      message: t('importModal.success', { count: created.length }),
    });
    onClose();
  };

  return (
    <Modal
      opened
      onClose={onClose}
      title={t('importModal.title')}
      size={1200}
      centered
      closeOnEscape={false}
      closeOnClickOutside={false}
      styles={{
        content: { display: 'flex', flexDirection: 'column' },
        body: {
          display: 'flex',
          flexDirection: 'column',
          flex: 1,
          minHeight: 0,
        },
      }}
    >
      {hasDuplicates && !duplicateAlertHidden && (
        <Alert
          color="yellow"
          mb="md"
          p="xs"
          style={{ flexShrink: 0 }}
          withCloseButton
          onClose={() => setDuplicateAlertHidden(true)}
        >
          {t('importModal.duplicateWarning')}
        </Alert>
      )}

      {isAdmin &&
        categorySuggestionsEnabled === false &&
        !categorySuggestionsOffHintHidden && (
          <Alert
            color="gray"
            mb="md"
            p="xs"
            style={{ flexShrink: 0 }}
            withCloseButton
            onClose={() => setCategorySuggestionsOffHintHidden(true)}
          >
            <Trans
              t={t}
              i18nKey="importModal.categorySuggestionsOff"
              components={{
                settingsLink: (
                  <Anchor component={Link} to="/settings/project" />
                ),
              }}
            />
          </Alert>
        )}

      {categorySuggestionsQuery.isError && (
        <Alert color="yellow" mb="md" p="xs" style={{ flexShrink: 0 }}>
          <Group justify="space-between" wrap="nowrap">
            <TextWithTooltipIcon
              tooltip={categorySuggestionsQuery.error.message}
            >
              <Text size="sm">
                {t('importModal.categorySuggestionsFailed')}
              </Text>
            </TextWithTooltipIcon>
            <Button
              size="xs"
              variant="light"
              color="yellow"
              onClick={() => void categorySuggestionsQuery.refetch()}
            >
              {t('importModal.retryCategorySuggestions')}
            </Button>
          </Group>
        </Alert>
      )}

      <form
        onSubmit={handleSubmit}
        style={{
          display: 'flex',
          flexDirection: 'column',
          flex: 1,
          minHeight: 0,
        }}
      >
        <div
          ref={scrollContainerRef}
          style={{
            flex: 1,
            overflowY: 'auto',
            minHeight: 0,
            paddingRight: 'var(--mantine-spacing-md)',
          }}
        >
          <div
            style={{
              display: 'grid',
              gridTemplateColumns: gridColumns,
              gap: gridGap,
              alignItems: 'start',
            }}
          >
            <div
              data-sticky-header
              className={styles.stickyHeader}
              style={stickyHeaderRowStyle}
            >
              <div
                style={{
                  display: 'grid',
                  gridTemplateColumns: gridColumns,
                  gap: gridGap,
                  alignItems: 'center',
                }}
              >
                <Checkbox
                  checked={allSelected}
                  indeterminate={someSelected && !allSelected}
                  onChange={handleToggleAll}
                />
                <Text fw={700} size="sm">
                  {t('importModal.columns.date')}
                </Text>
                <Text fw={700} size="sm">
                  {t('importModal.columns.type')}
                </Text>
                <Text fw={700} size="sm">
                  {t('importModal.columns.description')}
                </Text>
                <Text fw={700} size="sm">
                  {t('importModal.columns.amount')}
                </Text>
                <Text fw={700} size="sm">
                  {t('importModal.columns.category')}
                </Text>
              </div>
            </div>

            {expenses.map((_, index) => (
              <ImportedTransactionRow
                key={index}
                index={index}
                form={form}
                categorySuggestion={categorySuggestions?.[index] ?? null}
                categorySuggestionLoading={
                  categorySuggestionsQuery.isFetching && !categorySuggestions
                }
              />
            ))}
          </div>
        </div>

        <Group justify="flex-end" mt="md" style={{ flexShrink: 0 }}>
          <Button
            type="submit"
            loading={importTransactions.isPending}
            disabled={noneSelected}
          >
            {t('importModal.importButton')}
          </Button>
        </Group>
      </form>
      {pendingImport && (
        <SubscriptionPriceUpdatesModal
          updates={pendingImport.priceUpdates}
          importing={importTransactions.isPending}
          onUpdate={(selected) =>
            void runImport(
              pendingImport.items,
              selected.map((update) => ({
                subscriptionId: update.subscriptionId,
                from: update.date.format(ISO_DATE_FORMAT),
                cost: update.newCost.abs().toFixed(2),
              })),
            )
          }
          onSkip={() => void runImport(pendingImport.items, [])}
          onCancel={() => setPendingImport(null)}
        />
      )}
    </Modal>
  );
}
