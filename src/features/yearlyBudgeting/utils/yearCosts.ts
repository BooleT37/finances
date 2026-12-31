import type { Dayjs } from 'dayjs';
import type Decimal from 'decimal.js';

import type { Transaction } from '~/features/transactions/schema';
import { costWithoutComponents } from '~/features/transactions/utils/costWithoutComponents';
import { decimalAverage, decimalSum } from '~/shared/utils/decimalMath';

/** A transaction without its components, or one of the components. */
export interface YearCost {
  cost: Decimal;
  date: Dayjs;
  categoryId: number;
  subcategoryId: number | null;
  /** Always missing on components, since they are not part of the subscription. */
  subscriptionId: number | null;
}

export interface YearFigures {
  /** Everything in the year, including months that aren't counted. */
  total: Decimal;
  monthlyAverage: Decimal;
}

export function getYearCosts(transactions: Transaction[]): YearCost[] {
  return transactions
    .flatMap(({ components, ...tx }) => [
      { ...tx, cost: costWithoutComponents(tx.cost, components) },
      ...components.map((component) => ({
        ...component,
        date: tx.date,
        subscriptionId: null,
      })),
    ])
    .filter(({ cost }) => !cost.isZero());
}

/**
 * The average is taken over `countedMonths`, including the ones without costs,
 * so that the averages of categories add up to the average of their group.
 */
export function getYearFigures(
  costs: YearCost[],
  countedMonths: number[],
): YearFigures {
  const getSum = (items: YearCost[]) =>
    decimalSum(...items.map(({ cost }) => cost));
  return {
    total: getSum(costs),
    monthlyAverage: decimalAverage(
      ...countedMonths.map((month) =>
        getSum(costs.filter(({ date }) => date.month() === month)),
      ),
    ),
  };
}
