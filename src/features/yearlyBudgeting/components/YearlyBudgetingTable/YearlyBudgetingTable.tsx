import { Alert, Group, Stack, Text } from '@mantine/core';
import { useAtomValue } from 'jotai';
import {
  MantineReactTable,
  MRT_ExpandButton,
  type MRT_ExpandedState,
  useMantineReactTable,
} from 'mantine-react-table-open';
import { useTranslation } from 'react-i18next';

import { NameWithOptionalIcon } from '~/features/categories/components/NameWithOptionalIcon';
import { MONTH_NAME_FORMAT } from '~/shared/constants';
import { useTableLocalization } from '~/shared/hooks/useTableLocalization';
import { getToday } from '~/shared/utils/today';
import { selectedYearAtom } from '~/stores/month';

import type { YearlyBudgetingRow } from './buildYearlyBudgetingRows';
import { useYearlyBudgetingRows } from './useYearlyBudgetingRows';
import { useYearlyBudgetingTableColumns } from './useYearlyBudgetingTableColumns';

const EMPTY_ROWS: YearlyBudgetingRow[] = [];

export function YearlyBudgetingTable() {
  const { t, i18n } = useTranslation('yearlyBudgeting');
  const year = useAtomValue(selectedYearAtom);
  const data = useYearlyBudgetingRows(year);
  const columns = useYearlyBudgetingTableColumns(year, data?.lastYearTotal);
  const localization = useTableLocalization();

  const missingMonthNames = (data?.lastYearMissingMonths ?? []).map((month) =>
    getToday().month(month).locale(i18n.language).format(MONTH_NAME_FORMAT),
  );

  const table = useMantineReactTable({
    columns,
    data: data?.rows ?? EMPTY_ROWS,
    getSubRows: (row) => row.subRows,
    getRowId: (row) => row.id,
    enableExpanding: true,
    enableExpandAll: false,
    enableTopToolbar: false,
    enableBottomToolbar: false,
    enablePagination: false,
    enableColumnActions: false,
    enableColumnDragging: false,
    enableStickyHeader: true,
    enableStickyFooter: true,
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
        // subtract 2px for the MRT Paper's 1px top + 1px bottom border
        maxHeight:
          'calc(100dvh - var(--app-shell-header-height) - var(--app-shell-padding) * 2 - 2px)',
      },
    },
    // The column group has no footer, but MRT still renders an empty row for it
    mantineTableFooterRowProps: ({ footerGroup }) => ({
      display: footerGroup.depth === 0 ? 'none' : undefined,
    }),
    mantineTableFooterCellProps: {
      style: {
        padding:
          'var(--table-vertical-spacing) var(--table-horizontal-spacing, var(--mantine-spacing-xs))',
      },
    },
    displayColumnDefOptions: {
      'mrt-row-expand': {
        header: t('columns.name'),
        Footer: () => (
          <Text size="sm" fw={600}>
            {t('grandTotal')}
          </Text>
        ),
        Cell: ({ row, table: tableInstance }) => (
          <Group align="center" gap="xs" wrap="nowrap">
            <MRT_ExpandButton row={row} table={tableInstance} />
            <NameWithOptionalIcon
              name={row.original.name}
              icon={row.original.icon}
              reserveIconSpace={row.depth > 0}
            />
          </Group>
        ),
        size: 240,
      },
    },
    mantineTableBodyCellProps: {
      style: { padding: '6px var(--mantine-spacing-xs)' },
    },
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
      {missingMonthNames.length > 0 && (
        <Alert color="yellow" p="xs">
          {t('missingMonths', {
            year: year - 1,
            months: missingMonthNames.join(', '),
          })}
        </Alert>
      )}
      <MantineReactTable table={table} />
    </Stack>
  );
}
