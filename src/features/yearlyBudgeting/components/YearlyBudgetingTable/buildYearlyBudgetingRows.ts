import Decimal from 'decimal.js';

import type { Category } from '~/features/categories/schema';
import type { YearForecast } from '~/features/yearlyBudgeting/schema';
import {
  getYearFigures,
  type YearCost,
  type YearFigures,
} from '~/features/yearlyBudgeting/utils/yearCosts';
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
  /** What the figures of the last year are made of. */
  lastYearCosts: YearCost[];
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
  lastYearCosts: YearCost[];
  /** Months of the last year that averages are based on. */
  countedMonths: number[];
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

function buildLastYear(
  lastYearCosts: YearCost[],
  { countedMonths }: RowSources,
): Pick<YearlyBudgetingRow, 'lastYearCosts' | 'lastYear'> {
  return {
    lastYearCosts,
    lastYear: getYearFigures(lastYearCosts, countedMonths),
  };
}

function buildSubscriptionRow(
  forecast: YearForecast,
  name: string,
  levelCosts: YearCost[],
  sources: RowSources,
): YearlyBudgetingRow {
  const { id, categoryId, subcategoryId, subscriptionId } = forecast;
  return {
    id: `subscription-${id}`,
    name,
    icon: null,
    ...buildLastYear(
      levelCosts.filter(
        (cost) =>
          subscriptionId !== null && cost.subscriptionId === subscriptionId,
      ),
      sources,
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
  remainderName: string,
  sources: RowSources,
): YearlyBudgetingRow[] {
  const isOnThisLevel = (item: YearForecast | YearCost) =>
    item.categoryId === categoryId && item.subcategoryId === subcategoryId;
  const costs = sources.lastYearCosts.filter(isOnThisLevel);
  const forecasts = sources.forecasts.filter(isOnThisLevel);
  const subscriptionRows = forecasts.flatMap((f) =>
    f.subscriptionName === null
      ? []
      : [buildSubscriptionRow(f, f.subscriptionName, costs, sources)],
  );
  const subscriptionCosts = new Set(
    subscriptionRows.flatMap((row) => row.lastYearCosts),
  );
  const forecast = forecasts.find((f) => f.subscriptionName === null);
  const months = forecast?.months ?? 12;

  return [
    ...subscriptionRows,
    {
      id: `remainder-${categoryId}-${subcategoryId}`,
      name: remainderName,
      icon: null,
      ...buildLastYear(
        costs.filter((cost) => !subscriptionCosts.has(cost)),
        sources,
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

type RowHeader = Pick<YearlyBudgetingRow, 'id' | 'name' | 'icon'>;

function buildSumRow(
  header: RowHeader,
  subRows: YearlyBudgetingRow[],
  sources: RowSources,
): YearlyBudgetingRow {
  return {
    ...header,
    ...buildLastYear(
      subRows.flatMap((row) => row.lastYearCosts),
      sources,
    ),
    plan: sumPlans(subRows),
    subRows,
  };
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
    sources.names.other,
    sources,
  );
  return rows.length === 1
    ? { ...rows[0], ...header }
    : buildSumRow(header, rows, sources);
}

function buildCategoryRow(
  category: Category,
  sources: RowSources,
): YearlyBudgetingRow {
  const header = {
    id: `category-${category.id}`,
    name: category.name,
    icon: category.icon,
  };
  if (category.subcategories.length === 0) {
    return buildRowWithSubscriptions(header, category.id, null, sources);
  }
  return buildSumRow(
    header,
    [
      ...category.subcategories.map((subcategory) =>
        buildRowWithSubscriptions(
          {
            id: `subcategory-${subcategory.id}`,
            name: subcategory.name,
            icon: null,
          },
          category.id,
          subcategory.id,
          sources,
        ),
      ),
      ...buildLowestLevelRows(category.id, null, sources.names.rest, sources),
    ],
    sources,
  );
}

export function buildYearlyBudgetingRows(
  categories: Category[],
  sources: RowSources,
): YearlyBudgetingRow[] {
  const { names } = sources;
  const buildRows = (groupCategories: Category[]) =>
    groupCategories.map((category) => buildCategoryRow(category, sources));

  return [
    buildSumRow(
      {
        id: 'expenses',
        name: names.expenses,
        icon: null,
      },
      buildRows(
        categories.filter((c) => !c.isIncome && c.type !== 'TO_SAVINGS'),
      ),
      sources,
    ),
    buildSumRow(
      {
        id: 'savings',
        name: names.savings,
        icon: null,
      },
      buildRows(categories.filter((c) => c.type === 'TO_SAVINGS')),
      sources,
    ),
    buildSumRow(
      {
        id: 'income',
        name: names.income,
        icon: null,
      },
      buildRows(categories.filter((c) => c.isIncome)),
      sources,
    ),
  ];
}
