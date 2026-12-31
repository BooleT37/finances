import Decimal from 'decimal.js';

import type { Category } from '~/features/categories/schema';
import type { YearForecast } from '~/features/yearlyBudgeting/schema';
import type {
  YearActuals,
  YearFigures,
} from '~/features/yearlyBudgeting/utils/YearActuals';
import { decimalSum } from '~/shared/utils/decimalMath';

export interface PlanFigures {
  /** On rows that sum up others, the average over the whole year. */
  monthlySum: Decimal;
  oneTimeSum: Decimal;
  total: Decimal;
}

export interface YearlyBudgetingRow {
  id: string;
  name: string;
  icon: string | null;
  lastYear: YearFigures;
  plan: PlanFigures;
  /** How many months the monthly sum is paid in. Missing on rows that sum up others. */
  months?: number;
  /** Missing on rows that sum up others, and in categories added after the plan was started. */
  forecast?: YearForecast;
  /** What the row's plan is saved under. Missing on rows that sum up others. */
  forecastKey?: Pick<YearForecast, 'categoryId' | 'subcategoryId'>;
  subRows?: YearlyBudgetingRow[];
}

interface RowNames {
  expenses: string;
  savings: string;
  income: string;
  rest: string;
  other: string;
}

interface RowSources {
  lastYearActuals: YearActuals;
  forecasts: YearForecast[];
  names: RowNames;
}

const ZERO = new Decimal(0);

function buildPlanFigures(
  monthlySum: Decimal,
  months: number,
  oneTimeSum: Decimal,
): PlanFigures {
  return {
    monthlySum,
    oneTimeSum,
    total: monthlySum.times(months).plus(oneTimeSum),
  };
}

export function sumPlans(rows: YearlyBudgetingRow[]): PlanFigures {
  const plans = rows
    .filter((row) => row.forecast?.isIncluded !== false)
    .map((row) => row.plan);
  const oneTimeSum = decimalSum(...plans.map((plan) => plan.oneTimeSum));
  const total = decimalSum(...plans.map((plan) => plan.total));
  return {
    monthlySum: total.minus(oneTimeSum).dividedBy(12),
    oneTimeSum,
    total,
  };
}

function subtractFigures(from: YearFigures, figures: YearFigures[]) {
  return {
    total: from.total.minus(decimalSum(...figures.map((f) => f.total))),
    monthlyAverage: from.monthlyAverage.minus(
      decimalSum(...figures.map((f) => f.monthlyAverage)),
    ),
  };
}

function buildSubscriptionRow(
  forecast: YearForecast,
  name: string,
  { lastYearActuals }: RowSources,
): YearlyBudgetingRow {
  const { id, categoryId, subcategoryId, subscriptionId } = forecast;
  return {
    id: `subscription-${id}`,
    name,
    icon: null,
    lastYear:
      subscriptionId === null
        ? { total: ZERO, monthlyAverage: ZERO }
        : lastYearActuals.getSubscription(
            subscriptionId,
            categoryId,
            subcategoryId,
          ),
    plan: buildPlanFigures(
      forecast.monthlySum,
      forecast.months,
      forecast.oneTimeSum,
    ),
    months: forecast.months,
    forecast,
    forecastKey: { categoryId, subcategoryId },
  };
}

/** One row per subscription, and a row for everything else. */
function buildLowestLevelRows(
  categoryId: number,
  subcategoryId: number | null,
  lastYear: YearFigures,
  remainderName: string,
  sources: RowSources,
): YearlyBudgetingRow[] {
  const forecasts = sources.forecasts.filter(
    (f) => f.categoryId === categoryId && f.subcategoryId === subcategoryId,
  );
  const subscriptionRows = forecasts.flatMap((f) =>
    f.subscriptionName === null
      ? []
      : [buildSubscriptionRow(f, f.subscriptionName, sources)],
  );
  const forecast = forecasts.find((f) => f.subscriptionName === null);
  const months = forecast?.months ?? 12;

  return [
    ...subscriptionRows,
    {
      id: `remainder-${categoryId}-${subcategoryId}`,
      name: remainderName,
      icon: null,
      lastYear: subtractFigures(
        lastYear,
        subscriptionRows.map((row) => row.lastYear),
      ),
      plan: buildPlanFigures(
        forecast?.monthlySum ?? ZERO,
        months,
        forecast?.oneTimeSum ?? ZERO,
      ),
      months,
      forecast,
      forecastKey: { categoryId, subcategoryId },
    },
  ];
}

type RowHeader = Pick<YearlyBudgetingRow, 'id' | 'name' | 'icon' | 'lastYear'>;

function buildSumRow(
  header: RowHeader,
  subRows: YearlyBudgetingRow[],
): YearlyBudgetingRow {
  return { ...header, plan: sumPlans(subRows), subRows };
}

function buildRowWithSubscriptions(
  header: RowHeader,
  categoryId: number,
  subcategoryId: number | null,
  sources: RowSources,
): YearlyBudgetingRow {
  const rows = buildLowestLevelRows(
    categoryId,
    subcategoryId,
    header.lastYear,
    sources.names.other,
    sources,
  );
  return rows.length === 1
    ? { ...rows[0], ...header }
    : buildSumRow(header, rows);
}

function buildCategoryRow(
  category: Category,
  sources: RowSources,
): YearlyBudgetingRow {
  const { lastYearActuals, names } = sources;
  const header = {
    id: `category-${category.id}`,
    name: category.name,
    icon: category.icon,
    lastYear: lastYearActuals.getCategory(category.id),
  };
  if (category.subcategories.length === 0) {
    return buildRowWithSubscriptions(header, category.id, null, sources);
  }
  return buildSumRow(header, [
    ...category.subcategories.map((subcategory) =>
      buildRowWithSubscriptions(
        {
          id: `subcategory-${subcategory.id}`,
          name: subcategory.name,
          icon: null,
          lastYear: lastYearActuals.getSubcategory(category.id, subcategory.id),
        },
        category.id,
        subcategory.id,
        sources,
      ),
    ),
    ...buildLowestLevelRows(
      category.id,
      null,
      lastYearActuals.getSubcategory(category.id, null),
      names.rest,
      sources,
    ),
  ]);
}

export function buildYearlyBudgetingRows(
  categories: Category[],
  sources: RowSources,
): YearlyBudgetingRow[] {
  const { lastYearActuals, names } = sources;
  const buildRows = (groupCategories: Category[]) =>
    groupCategories.map((category) => buildCategoryRow(category, sources));

  return [
    buildSumRow(
      {
        id: 'expenses',
        name: names.expenses,
        icon: null,
        lastYear: lastYearActuals.getTotalExpenses(),
      },
      buildRows(
        categories.filter((c) => !c.isIncome && c.type !== 'TO_SAVINGS'),
      ),
    ),
    buildSumRow(
      {
        id: 'savings',
        name: names.savings,
        icon: null,
        lastYear: lastYearActuals.getTotalSavings(),
      },
      buildRows(categories.filter((c) => c.type === 'TO_SAVINGS')),
    ),
    buildSumRow(
      {
        id: 'income',
        name: names.income,
        icon: null,
        lastYear: lastYearActuals.getTotalIncome(),
      },
      buildRows(categories.filter((c) => c.isIncome)),
    ),
  ];
}
