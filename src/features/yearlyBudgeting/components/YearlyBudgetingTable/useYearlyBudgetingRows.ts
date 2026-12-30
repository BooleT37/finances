import { useQuery } from '@tanstack/react-query';
import { useMemo } from 'react';
import { useTranslation } from 'react-i18next';

import { useSortAllCategoriesById } from '~/features/categories/facets/categoriesOrder';
import { getCategoriesQueryOptions } from '~/features/categories/queries';
import { getTransactionsQueryOptions } from '~/features/transactions/queries';
import { getYearForecastsQueryOptions } from '~/features/yearlyBudgeting/queries';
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
  type PlanFigures,
  sumPlans,
  type YearlyBudgetingRow,
} from './buildYearlyBudgetingRows';

interface YearlyBudgetingData {
  rows: YearlyBudgetingRow[];
  lastYearTotal: YearFigures;
  /** Missing until the plan is started. */
  planTotal: PlanFigures | undefined;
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
  const { data: forecasts } = useQuery(getYearForecastsQueryOptions(year));
  const { sortAllCategoriesById, isSuccess: isCategoriesOrderLoaded } =
    useSortAllCategoriesById();

  return useMemo(() => {
    if (
      !categories ||
      !lastYearTransactions ||
      !forecasts ||
      !isCategoriesOrderLoaded
    ) {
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

    const rows = buildYearlyBudgetingRows(sortedCategories, {
      lastYearActuals,
      forecasts,
      names: {
        expenses: t('expenses'),
        savings: t('savings'),
        income: t('income'),
        rest: t('restSubcategory'),
        other: t('other'),
      },
    });

    return {
      rows,
      planTotal: forecasts.length > 0 ? sumPlans(rows) : undefined,
      lastYearTotal: lastYearActuals.getTotal(),
      lastYearMissingMonths: getMissingMonths(lastYearTransactions, year - 1),
    };
  }, [
    categories,
    lastYearTransactions,
    forecasts,
    isCategoriesOrderLoaded,
    sortAllCategoriesById,
    year,
    t,
  ]);
}
