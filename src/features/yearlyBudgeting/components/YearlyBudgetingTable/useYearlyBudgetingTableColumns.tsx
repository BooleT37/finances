import { Text } from '@mantine/core';
import type Decimal from 'decimal.js';
import type { TFunction } from 'i18next';
import { createMRTColumnHelper, type MRT_Row } from 'mantine-react-table-open';
import { useMemo } from 'react';
import { useTranslation } from 'react-i18next';

import type { YearFigures } from '~/features/yearlyBudgeting/utils/YearActuals';
import { costToString } from '~/shared/utils/costToString';

import type {
  PlanFigures,
  YearlyBudgetingRow,
} from './buildYearlyBudgetingRows';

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

function buildPlanColumns(
  t: TFunction<'yearlyBudgeting'>,
  year: number,
  planTotal: PlanFigures,
) {
  const buildSumColumn = (figure: keyof PlanFigures, header: string) =>
    columnHelper.accessor((row) => row.plan[figure], {
      id: `plan-${figure}`,
      header,
      Cell: ({ row }) => (
        <Text size="sm">{costToString(row.original.plan[figure])}</Text>
      ),
      Footer: () => <TotalFooter cost={planTotal[figure]} />,
      sortingFn: sortWithinGroups((row) => row.plan[figure]),
      sortDescFirst: true,
      size: 110,
    });

  return [
    columnHelper.group({
      id: 'plan',
      header: t('columns.plan', { year }),
      columns: [
        buildSumColumn('monthlySum', t('columns.perMonth')),
        buildSumColumn('oneTimeSum', t('columns.oneTime')),
        buildSumColumn('total', t('columns.total')),
      ],
    }),
    columnHelper.accessor((row) => row.forecast?.comment ?? '', {
      id: 'comment',
      header: t('columns.comment'),
      enableSorting: false,
    }),
  ];
}

export function useYearlyBudgetingTableColumns(
  year: number,
  lastYearTotal: YearFigures | undefined,
  planTotal: PlanFigures | undefined,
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
            size: 170,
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
            size: 110,
          }),
        ],
      }),
      ...(planTotal ? buildPlanColumns(t, year, planTotal) : []),
    ],
    [t, year, lastYearTotal, planTotal],
  );
}
