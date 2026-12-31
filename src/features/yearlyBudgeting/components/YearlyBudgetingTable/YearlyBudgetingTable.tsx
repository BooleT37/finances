import { Group, Stack, Text } from '@mantine/core';
import { IconRepeat } from '@tabler/icons-react';
import { useAtomValue } from 'jotai';
import {
  MantineReactTable,
  MRT_ExpandAllButton,
  MRT_ExpandButton,
  type MRT_ExpandedState,
  useMantineReactTable,
} from 'mantine-react-table-open';
import { useTranslation } from 'react-i18next';

import { NameWithOptionalIcon } from '~/features/categories/components/NameWithOptionalIcon';
import { useTableLocalization } from '~/shared/hooks/useTableLocalization';
import { selectedYearAtom } from '~/stores/month';

import type { YearlyBudgetingRow } from './buildYearlyBudgetingRows';
import { StartPlanningButton } from './StartPlanningButton';
import { useSaveYearForecast } from './useSaveYearForecast';
import { useYearlyBudgetingRows } from './useYearlyBudgetingRows';
import { useYearlyBudgetingTableColumns } from './useYearlyBudgetingTableColumns';
import styles from './YearlyBudgetingTable.module.css';

const FIRST_COLUMNS_OF_GROUPS = [
  'lastYear',
  'lastYearAverage',
  'plan',
  'plan-isIncluded',
  'comment',
];

const getColumnClassName = (columnId: string) =>
  FIRST_COLUMNS_OF_GROUPS.includes(columnId) ? styles.groupStart : undefined;

const EMPTY_ROWS: YearlyBudgetingRow[] = [];

export function YearlyBudgetingTable() {
  const { t } = useTranslation('yearlyBudgeting');
  const year = useAtomValue(selectedYearAtom);
  const data = useYearlyBudgetingRows(year);
  const columns = useYearlyBudgetingTableColumns(
    year,
    data?.lastYearTotal,
    data?.planTotal,
    useSaveYearForecast(year),
  );
  const localization = useTableLocalization();

  const table = useMantineReactTable({
    columns,
    data: data?.rows ?? EMPTY_ROWS,
    getSubRows: (row) => row.subRows,
    getRowId: (row) => row.id,
    enableExpanding: true,
    enableTopToolbar: false,
    enableBottomToolbar: false,
    enablePagination: false,
    enableColumnActions: false,
    enableColumnDragging: false,
    enableStickyHeader: true,
    enableStickyFooter: true,
    editDisplayMode: 'cell',
    enableEditing: true,
    localization,
    initialState: {
      expanded: {
        expenses: true,
        savings: true,
        income: true,
      } as MRT_ExpandedState,
      density: 'xs',
    },
    state: {
      isLoading: !data,
    },
    mantineTableContainerProps: {
      style: {
        // subtract the button with the gap below it, and 2px for the MRT Paper's
        // 1px top + 1px bottom border
        maxHeight:
          'calc(100dvh - var(--app-shell-header-height) - var(--app-shell-padding) * 2 - 36px - var(--mantine-spacing-sm) - 2px)',
      },
    },
    // The column group has no footer, but MRT still renders an empty row for it
    mantineTableFooterRowProps: ({ footerGroup }) => ({
      display: footerGroup.depth === 0 ? 'none' : undefined,
    }),
    mantineTableHeadRowProps: ({ headerGroup }) => ({
      className: headerGroup.depth === 0 ? styles.groupHeaderRow : undefined,
    }),
    mantineTableHeadCellProps: ({ column }) => ({
      className: getColumnClassName(column.id),
    }),
    mantineTableFooterCellProps: ({ column }) => ({
      className: getColumnClassName(column.id),
      style: {
        padding:
          'var(--table-vertical-spacing) var(--table-horizontal-spacing, var(--mantine-spacing-xs))',
      },
    }),
    displayColumnDefOptions: {
      'mrt-row-expand': {
        header: t('columns.name'),
        Header: ({ table: tableInstance }) => (
          <Group gap="xs" wrap="nowrap">
            <MRT_ExpandAllButton table={tableInstance} />
            {t('columns.name')}
          </Group>
        ),
        Footer: () => (
          <Text size="sm" fw={600}>
            {t('grandTotal')}
          </Text>
        ),
        Cell: ({ row, table: tableInstance }) => (
          <Group align="center" gap="xs" wrap="nowrap">
            <MRT_ExpandButton row={row} table={tableInstance} />
            {row.original.forecast?.subscriptionName ? (
              <Group gap={4} wrap="nowrap">
                <IconRepeat size="1.25em" aria-label={t('subscription')} />
                {row.original.name}
              </Group>
            ) : (
              <NameWithOptionalIcon
                name={row.original.name}
                icon={row.original.icon}
                reserveIconSpace={row.depth > 0}
              />
            )}
          </Group>
        ),
        size: 240,
      },
    },
    mantineTableBodyCellProps: ({ column, row }) => ({
      'data-testing-column': column.id,
      className: getColumnClassName(column.id),
      style: {
        padding: '6px var(--mantine-spacing-xs)',
        ...(column.parent?.id === 'plan' &&
          row.original.forecast?.isIncluded === false && {
            color: 'var(--mantine-color-dimmed)',
            textDecoration: 'line-through',
          }),
      },
    }),
    mantineTableBodyRowProps: ({ row }) => ({
      style: {
        background:
          row.depth === 0
            ? '#e0e0e0'
            : row.depth === 1
              ? '#f0f0f0'
              : 'transparent',
      },
    }),
  });

  return (
    <Stack gap="sm">
      {data && (
        <StartPlanningButton
          year={year}
          isPlanStarted={data.planTotal !== undefined}
          lastYearMissingMonths={data.lastYearMissingMonths}
        />
      )}
      <MantineReactTable table={table} />
    </Stack>
  );
}
