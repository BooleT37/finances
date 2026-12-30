import { useQuery } from '@tanstack/react-query';
import { useMemo } from 'react';
import { useTranslation } from 'react-i18next';

import { useSortAllCategoriesById } from '~/features/categories/facets/categoriesOrder';
import { getCategoriesQueryOptions } from '~/features/categories/queries';
import { getTransactionsQueryOptions } from '~/features/transactions/queries';
import {
  getCountedMonths,
  getMissingMonths,
} from '~/features/yearlyBudgeting/utils/finishedMonths';
import {
  YearActuals,
  type YearFigures,
} from '~/features/yearlyBudgeting/utils/YearActuals';

import {
  buildYearlyBudgetingRows,
  type YearlyBudgetingRow,
} from './buildYearlyBudgetingRows';

interface YearlyBudgetingData {
  rows: YearlyBudgetingRow[];
  lastYearTotal: YearFigures;
  lastYearMissingMonths: number[];
}

export function useYearlyBudgetingRows(
  year: number,
): YearlyBudgetingData | undefined {
  const { t } = useTranslation('yearlyBudgeting');
  const { data: categories } = useQuery(getCategoriesQueryOptions());
  const { data: lastYearTransactions } = useQuery(
    getTransactionsQueryOptions(year - 1),
  );
  const { sortAllCategoriesById, isSuccess: isCategoriesOrderLoaded } =
    useSortAllCategoriesById();

  return useMemo(() => {
    if (!categories || !lastYearTransactions || !isCategoriesOrderLoaded) {
      return undefined;
    }

    const sortedCategories = categories
      .filter((c) => c.type !== 'FROM_SAVINGS')
      .toSorted((a, b) => sortAllCategoriesById(a.id, b.id));
    const lastYearActuals = new YearActuals(
      lastYearTransactions,
      sortedCategories,
      getCountedMonths(lastYearTransactions, year - 1),
    );

    return {
      rows: buildYearlyBudgetingRows(sortedCategories, lastYearActuals, {
        expenses: t('expenses'),
        savings: t('savings'),
        income: t('income'),
        rest: t('restSubcategory'),
      }),
      lastYearTotal: lastYearActuals.getTotal(),
      lastYearMissingMonths: getMissingMonths(lastYearTransactions, year - 1),
    };
  }, [
    categories,
    lastYearTransactions,
    isCategoriesOrderLoaded,
    sortAllCategoriesById,
    year,
    t,
  ]);
}
