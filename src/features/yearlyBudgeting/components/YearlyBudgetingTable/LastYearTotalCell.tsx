import { HoverCard, Text } from '@mantine/core';
import type { ReactNode } from 'react';
import { useTranslation } from 'react-i18next';

import { useFormatComponentName } from '~/features/transactions/utils/useFormatComponentName';
import {
  sortLargestFirst,
  type YearCost,
} from '~/features/yearlyBudgeting/utils/yearCosts';
import { CostList } from '~/shared/components/CostList';
import { DATE_FORMAT } from '~/shared/constants';
import { costToString } from '~/shared/utils/costToString';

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

function TotalWithBreakdown({
  row,
  breakdown,
}: {
  row: YearlyBudgetingRow;
  breakdown: ReactNode;
}) {
  const total = <Text size="sm">{costToString(row.lastYear.total)}</Text>;

  if (row.lastYearCosts.length === 0) {
    return total;
  }

  return (
    <HoverCard
      width={340}
      position="right-start"
      withArrow
      shadow="md"
      openDelay={150}
    >
      <HoverCard.Target>{total}</HoverCard.Target>
      <HoverCard.Dropdown>{breakdown}</HoverCard.Dropdown>
    </HoverCard>
  );
}

export function LastYearTotalCell({ row }: { row: YearlyBudgetingRow }) {
  return (
    <TotalWithBreakdown
      row={row}
      breakdown={<TransactionList costs={row.lastYearCosts} />}
    />
  );
}

/** Lists categories: among all transactions of a group, the rent would hide the rest. */
export function LastYearGroupTotalCell({ row }: { row: YearlyBudgetingRow }) {
  return (
    <TotalWithBreakdown
      row={row}
      breakdown={<CategoryList categories={row.subRows ?? []} />}
    />
  );
}
