import { HoverCard, Text } from '@mantine/core';
import type { ReactNode } from 'react';
import { useTranslation } from 'react-i18next';

import { useFormatComponentName } from '~/features/transactions/utils/useFormatComponentName';
import {
  sortLargestFirst,
  sumCostsByMonth,
  type YearCost,
} from '~/features/yearlyBudgeting/utils/yearCosts';
import { CostList } from '~/shared/components/CostList';
import { DATE_FORMAT, MONTH_NAME_FORMAT } from '~/shared/constants';
import { costToString } from '~/shared/utils/costToString';
import { getToday } from '~/shared/utils/today';

import type { YearlyBudgetingRow } from './buildYearlyBudgetingRows';

/** Fits a whole year of monthly payments. */
const MAX_VISIBLE = 12;

function TransactionList({ costs }: { costs: YearCost[] }) {
  const { t } = useTranslation('yearlyBudgeting');
  const formatComponentName = useFormatComponentName();

  return (
    <CostList
      title={t('totalBreakdown.transactions', { count: costs.length })}
      limit={MAX_VISIBLE}
      items={sortLargestFirst(costs).map(
        ({ key, name, parentName, cost, date }) => ({
          key,
          name:
            (parentName === null
              ? name
              : formatComponentName({ name }, { name: parentName })) ||
            t('totalBreakdown.noName'),
          cost,
          extra: date.format(DATE_FORMAT),
        }),
      )}
    />
  );
}

function CategoryList({ categories }: { categories: YearlyBudgetingRow[] }) {
  const { t } = useTranslation('yearlyBudgeting');
  const items = categories
    .filter((category) => category.lastYearCosts.length > 0)
    .map(({ id, name, lastYear }) => ({ key: id, name, cost: lastYear.total }))
    .toSorted((a, b) => b.cost.abs().comparedTo(a.cost.abs()));

  return (
    <CostList
      title={t('totalBreakdown.categories', { count: items.length })}
      limit={MAX_VISIBLE}
      items={items}
    />
  );
}

function MonthList({ costs }: { costs: YearCost[] }) {
  const { t, i18n } = useTranslation('yearlyBudgeting');

  return (
    <CostList
      title={t('monthBreakdown')}
      items={sumCostsByMonth(costs).map(({ month, total, hasCosts }) => ({
        key: String(month),
        name: getToday()
          .month(month)
          .locale(i18n.language)
          .format(MONTH_NAME_FORMAT),
        cost: total,
        secondary: !hasCosts,
      }))}
    />
  );
}

function ValueWithBreakdown({
  row,
  value,
  breakdown,
}: {
  row: YearlyBudgetingRow;
  value: ReactNode;
  breakdown: ReactNode;
}) {
  const text = <Text size="sm">{value}</Text>;

  if (row.lastYearCosts.length === 0) {
    return text;
  }

  return (
    <HoverCard
      width={340}
      position="right-start"
      withArrow
      shadow="md"
      openDelay={150}
    >
      <HoverCard.Target>{text}</HoverCard.Target>
      <HoverCard.Dropdown>{breakdown}</HoverCard.Dropdown>
    </HoverCard>
  );
}

export function LastYearMonthsCell({ row }: { row: YearlyBudgetingRow }) {
  return (
    <ValueWithBreakdown
      row={row}
      value={row.lastYear.months}
      breakdown={<MonthList costs={row.lastYearCosts} />}
    />
  );
}

export function LastYearTotalCell({ row }: { row: YearlyBudgetingRow }) {
  return (
    <ValueWithBreakdown
      row={row}
      value={costToString(row.lastYear.total)}
      breakdown={<TransactionList costs={row.lastYearCosts} />}
    />
  );
}

/** Lists categories: among all transactions of a group, the rent would hide the rest. */
export function LastYearGroupTotalCell({ row }: { row: YearlyBudgetingRow }) {
  return (
    <ValueWithBreakdown
      row={row}
      value={costToString(row.lastYear.total)}
      breakdown={<CategoryList categories={row.subRows ?? []} />}
    />
  );
}
