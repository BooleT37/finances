import { Text } from '@mantine/core';
import type Decimal from 'decimal.js';
import { createMRTColumnHelper, type MRT_Row } from 'mantine-react-table-open';
import { useMemo } from 'react';
import { useTranslation } from 'react-i18next';

import type { YearFigures } from '~/features/yearlyBudgeting/utils/YearActuals';
import { costToString } from '~/shared/utils/costToString';

import type { YearlyBudgetingRow } from './buildYearlyBudgetingRows';

const columnHelper = createMRTColumnHelper<YearlyBudgetingRow>();

type SortableRow = Pick<MRT_Row<YearlyBudgetingRow>, 'depth' | 'original'>;

const sortWithinGroups =
  (getCost: (row: YearlyBudgetingRow) => Decimal) =>
  (rowA: SortableRow, rowB: SortableRow) =>
    rowA.depth === 0
      ? 0
      : getCost(rowA.original).abs().comparedTo(getCost(rowB.original).abs());

function TotalFooter({ cost }: { cost: Decimal | undefined }) {
  return (
    <Text size="sm" fw={600}>
      {cost && costToString(cost)}
    </Text>
  );
}

export function useYearlyBudgetingTableColumns(
  year: number,
  lastYearTotal: YearFigures | undefined,
) {
  const { t } = useTranslation('yearlyBudgeting');

  return useMemo(
    () => [
      columnHelper.group({
        id: 'lastYear',
        header: t('columns.actual', { year: year - 1 }),
        columns: [
          columnHelper.accessor((row) => row.lastYear.monthlyAverage, {
            id: 'lastYearAverage',
            header: t('columns.averagePerMonth'),
            Cell: ({ row }) => (
              <Text size="sm">
                {costToString(row.original.lastYear.monthlyAverage)}
              </Text>
            ),
            Footer: () => <TotalFooter cost={lastYearTotal?.monthlyAverage} />,
            sortingFn: sortWithinGroups((row) => row.lastYear.monthlyAverage),
            sortDescFirst: true,
            size: 160,
          }),
          columnHelper.accessor((row) => row.lastYear.total, {
            id: 'lastYearTotal',
            header: t('columns.total'),
            Cell: ({ row }) => (
              <Text size="sm">{costToString(row.original.lastYear.total)}</Text>
            ),
            Footer: () => <TotalFooter cost={lastYearTotal?.total} />,
            sortingFn: sortWithinGroups((row) => row.lastYear.total),
            sortDescFirst: true,
            size: 160,
          }),
        ],
      }),
    ],
    [t, year, lastYearTotal],
  );
}
