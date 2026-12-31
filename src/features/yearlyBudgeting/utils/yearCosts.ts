import type { Dayjs } from 'dayjs';
import type Decimal from 'decimal.js';
import { range } from 'ramda';

import type { Transaction } from '~/features/transactions/schema';
import { costWithoutComponents } from '~/features/transactions/utils/costWithoutComponents';
import { decimalAverage, decimalSum } from '~/shared/utils/decimalMath';

/** A transaction without its components, or one of the components. */
export interface YearCost {
  key: string;
  name: string;
  /** Name of the transaction a component belongs to. Missing on transactions. */
  parentName: string | null;
  cost: Decimal;
  date: Dayjs;
  categoryId: number;
  subcategoryId: number | null;
  /** Always missing on components, since they are not part of the subscription. */
  subscriptionId: number | null;
}

export interface YearFigures {
  total: Decimal;
  monthlyAverage: Decimal;
  /** How many months have costs. Missing on rows that sum up others. */
  months?: number;
}

export function getYearCosts(transactions: Transaction[]): YearCost[] {
  return transactions
    .flatMap(({ components, ...tx }) => [
      {
        ...tx,
        key: `transaction-${tx.id}`,
        parentName: null,
        cost: costWithoutComponents(tx.cost, components),
      },
      ...components.map((component) => ({
        ...component,
        key: `component-${component.id}`,
        parentName: tx.name,
        date: tx.date,
        subscriptionId: null,
      })),
    ])
    .filter(({ cost }) => !cost.isZero());
}

/** Equal costs go by date. */
export const sortLargestFirst = (costs: YearCost[]) =>
  costs.toSorted(
    (a, b) => b.cost.abs().comparedTo(a.cost.abs()) || a.date.diff(b.date),
  );

const sumCosts = (costs: YearCost[]) =>
  decimalSum(...costs.map(({ cost }) => cost));

export function sumCostsByMonth(costs: YearCost[]) {
  const costsByMonth = Object.groupBy(costs, ({ date }) => date.month());
  return range(0, 12).map((month) => {
    const monthCosts = costsByMonth[month] ?? [];
    return {
      month,
      total: sumCosts(monthCosts),
      hasCosts: monthCosts.length > 0,
    };
  });
}

export function averageOverMonthsWithCosts(costs: YearCost[]): YearFigures {
  const costsByMonth = Object.values(
    Object.groupBy(costs, ({ date }) => date.month()),
  );
  return {
    total: sumCosts(costs),
    monthlyAverage: decimalAverage(
      ...costsByMonth.map((monthCosts = []) => sumCosts(monthCosts)),
    ),
    months: costsByMonth.length,
  };
}

/**
 * For rows that sum up others. All of them are averaged over the same months,
 * so that they can be compared and added up. The total also includes months
 * that aren't counted.
 */
export function averageOverCountedMonths(
  costs: YearCost[],
  countedMonths: number[],
): YearFigures {
  return {
    total: sumCosts(costs),
    monthlyAverage: decimalAverage(
      ...countedMonths.map((month) =>
        sumCosts(costs.filter(({ date }) => date.month() === month)),
      ),
    ),
  };
}
