import { Box, Group, Text, VisuallyHidden } from '@mantine/core';
import Decimal from 'decimal.js';
import type { TFunction } from 'i18next';
import {
  createMRTColumnHelper,
  type MRT_Cell,
  type MRT_Row,
  type MRT_TableInstance,
} from 'mantine-react-table-open';
import { clamp } from 'ramda';
import {
  type FocusEvent,
  type KeyboardEvent,
  type ReactNode,
  useMemo,
} from 'react';
import { useTranslation } from 'react-i18next';

import type { YearFigures } from '~/features/yearlyBudgeting/utils/yearCosts';
import { costToString } from '~/shared/utils/costToString';
import { openCellForEditing } from '~/shared/utils/table/openCellForEditing';

import type {
  PlanFigures,
  YearlyBudgetingRow,
} from './buildYearlyBudgetingRows';
import { IncludeSubscriptionCheckbox } from './IncludeSubscriptionCheckbox';
import {
  LastYearGroupTotalCell,
  LastYearMonthsCell,
  LastYearTotalCell,
} from './LastYearCells';
import { ResetPlanButton, StartPlanButton } from './PlanButtons';
import type { useSaveYearForecast } from './useSaveYearForecast';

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

function GroupHeaderWithButton({
  title,
  button,
}: {
  title: string;
  button: ReactNode;
}) {
  return (
    <Group gap="xs" wrap="nowrap">
      <Box flex={1} />
      {title}
      <Group flex={1} justify="flex-end">
        {button}
      </Group>
    </Group>
  );
}

type SaveForecast = ReturnType<typeof useSaveYearForecast>;

const isEditable = (row: MRT_Row<YearlyBudgetingRow>) =>
  row.original.forecastKey !== undefined;

const openOnClick = ({
  row,
  cell,
  table,
}: {
  row: MRT_Row<YearlyBudgetingRow>;
  cell: MRT_Cell<YearlyBudgetingRow>;
  table: MRT_TableInstance<YearlyBudgetingRow>;
}) => ({
  onClick: () => {
    if (isEditable(row)) {
      openCellForEditing(table, cell);
    }
  },
});

const buildEditKeyHandler =
  (table: MRT_TableInstance<YearlyBudgetingRow>) =>
  (event: KeyboardEvent<HTMLInputElement>) => {
    if (event.key === 'Escape') {
      event.stopPropagation();
      table.setEditingCell(null);
    } else if (event.key === 'Enter') {
      event.currentTarget.blur();
    }
  };

function buildPlanColumns(
  t: TFunction<'yearlyBudgeting'>,
  year: number,
  planTotal: PlanFigures,
  lastYearMissingMonths: number[],
  saveForecast: SaveForecast,
) {
  const buildSumColumn = (figure: keyof PlanFigures, header: string) =>
    columnHelper.accessor((row) => row.plan[figure].abs().toNumber(), {
      id: `plan-${figure}`,
      header,
      Cell: ({ row }) => (
        <Text size="sm">{costToString(row.original.plan[figure])}</Text>
      ),
      enableEditing: false,
      Footer: () => <TotalFooter cost={planTotal[figure]} />,
      sortingFn: sortWithinGroups((row) => row.plan[figure]),
      sortDescFirst: true,
      size: 110,
    });

  const buildEditableSumColumn = (
    figure: 'monthlySum' | 'oneTimeSum',
    header: string,
  ) => ({
    ...buildSumColumn(figure, header),
    enableEditing: isEditable,
    mantineTableBodyCellProps: openOnClick,
    mantineEditTextInputProps: ({
      row,
      table,
    }: {
      row: MRT_Row<YearlyBudgetingRow>;
      table: MRT_TableInstance<YearlyBudgetingRow>;
    }) => ({
      type: 'number',
      onBlur: (event: FocusEvent<HTMLInputElement>) => {
        const entered = new Decimal(event.target.value || 0).abs();
        if (!entered.eq(row.original.plan[figure].abs())) {
          saveForecast(row.original, { [figure]: entered.toString() });
        }
      },
      onKeyDown: buildEditKeyHandler(table),
    }),
  });

  return [
    columnHelper.group({
      id: 'plan',
      header: t('columns.plan', { year }),
      mantineTableHeadCellProps: {
        children: (
          <GroupHeaderWithButton
            title={t('columns.plan', { year })}
            button={
              <ResetPlanButton
                year={year}
                lastYearMissingMonths={lastYearMissingMonths}
              />
            }
          />
        ),
      },
      columns: [
        columnHelper.display({
          id: 'plan-isIncluded',
          header: t('columns.isIncluded'),
          Header: () => (
            <VisuallyHidden>{t('columns.isIncluded')}</VisuallyHidden>
          ),
          Cell: ({ row: { original } }) =>
            original.forecast?.subscriptionName && (
              <IncludeSubscriptionCheckbox
                year={year}
                name={original.name}
                forecast={original.forecast}
              />
            ),
          enableEditing: false,
          size: 40,
        }),
        buildEditableSumColumn('monthlySum', t('columns.perMonth')),
        columnHelper.accessor((row) => row.months, {
          id: 'plan-months',
          header: t('columns.months'),
          enableSorting: false,
          enableEditing: isEditable,
          size: 90,
          mantineTableBodyCellProps: openOnClick,
          mantineEditTextInputProps: ({ row, table }) => ({
            type: 'number',
            min: 1,
            max: 12,
            onBlur: (event) => {
              const months = clamp(
                1,
                12,
                Math.round(Number(event.target.value || 12)),
              );
              if (months !== row.original.months) {
                saveForecast(row.original, { months });
              }
            },
            onKeyDown: buildEditKeyHandler(table),
          }),
        }),
        buildEditableSumColumn('oneTimeSum', t('columns.oneTime')),
        buildSumColumn('total', t('columns.total')),
      ],
    }),
    columnHelper.accessor((row) => row.forecast?.comment ?? '', {
      id: 'comment',
      header: t('columns.comment'),
      enableSorting: false,
      enableEditing: isEditable,
      mantineTableBodyCellProps: openOnClick,
      mantineEditTextInputProps: ({ row, table }) => ({
        onBlur: (event) => {
          const { value } = event.target;
          if (value !== (row.original.forecast?.comment ?? '')) {
            saveForecast(row.original, { comment: value });
          }
        },
        onKeyDown: buildEditKeyHandler(table),
      }),
    }),
  ];
}

export function useYearlyBudgetingTableColumns(
  year: number,
  lastYearTotal: YearFigures | undefined,
  planTotal: PlanFigures | undefined,
  lastYearMissingMonths: number[] | undefined,
  saveForecast: SaveForecast,
) {
  const { t } = useTranslation('yearlyBudgeting');

  return useMemo(
    () => [
      columnHelper.group({
        id: 'lastYear',
        header: t('columns.actual', { year: year - 1 }),
        mantineTableHeadCellProps: {
          children:
            lastYearMissingMonths && !planTotal ? (
              <GroupHeaderWithButton
                title={t('columns.actual', { year: year - 1 })}
                button={
                  <StartPlanButton
                    year={year}
                    lastYearMissingMonths={lastYearMissingMonths}
                  />
                }
              />
            ) : undefined,
        },
        columns: [
          columnHelper.accessor((row) => row.lastYear.monthlyAverage, {
            id: 'lastYearAverage',
            header: t('columns.perMonth'),
            enableEditing: false,
            Cell: ({ row }) => (
              <Text size="sm">
                {costToString(row.original.lastYear.monthlyAverage)}
              </Text>
            ),
            Footer: () => <TotalFooter cost={lastYearTotal?.monthlyAverage} />,
            sortingFn: sortWithinGroups((row) => row.lastYear.monthlyAverage),
            sortDescFirst: true,
            size: 110,
          }),
          columnHelper.accessor((row) => row.lastYear.months, {
            id: 'lastYearMonths',
            header: t('columns.months'),
            Cell: ({ row: { original } }) =>
              original.lastYear.months !== undefined && (
                <LastYearMonthsCell row={original} />
              ),
            enableSorting: false,
            enableEditing: false,
            size: 90,
          }),
          columnHelper.accessor((row) => row.lastYear.total, {
            id: 'lastYearTotal',
            header: t('columns.total'),
            enableEditing: false,
            Cell: ({ row }) =>
              row.depth === 0 ? (
                <LastYearGroupTotalCell row={row.original} />
              ) : (
                <LastYearTotalCell row={row.original} />
              ),
            Footer: () => <TotalFooter cost={lastYearTotal?.total} />,
            sortingFn: sortWithinGroups((row) => row.lastYear.total),
            sortDescFirst: true,
            size: 110,
          }),
        ],
      }),
      ...(planTotal && lastYearMissingMonths
        ? buildPlanColumns(
            t,
            year,
            planTotal,
            lastYearMissingMonths,
            saveForecast,
          )
        : []),
    ],
    [t, year, lastYearTotal, planTotal, lastYearMissingMonths, saveForecast],
  );
}
