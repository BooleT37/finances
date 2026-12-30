import { difference, intersection, range } from 'ramda';

import type { Transaction } from '~/features/transactions/schema';
import { getToday } from '~/shared/utils/today';

function getFinishedMonths(year: number): number[] {
  const today = getToday();
  if (year > today.year()) {
    return [];
  }
  return range(0, year === today.year() ? today.month() : 12);
}

/** Finished months of the year that have transactions: the ones averages are based on. */
export function getCountedMonths(
  transactions: Transaction[],
  year: number,
): number[] {
  return intersection(
    transactions.map((tx) => tx.date.month()),
    getFinishedMonths(year),
  );
}

/** Months that keep the next year from being planned: not over yet or without transactions. */
export function getMissingMonths(
  transactions: Transaction[],
  year: number,
): number[] {
  return difference(range(0, 12), getCountedMonths(transactions, year));
}
