import { ISO_DATE_FORMAT } from '~/shared/constants';

import type { HistoricalPriceInput, Subscription } from '../../schema';

export function toPriceHistoryInput(
  subscription: Subscription,
): HistoricalPriceInput[] {
  return subscription.priceHistory.map((price) => ({
    untilDate: price.untilDate.format(ISO_DATE_FORMAT),
    cost: price.cost.abs().toString(),
  }));
}

/**
 * Removes the price that starts at row `index`'s "from" date. Its period goes
 * to the price before it, or to the next price when it's the first one.
 */
export function removeHistoricalPrice(
  rows: HistoricalPriceInput[],
  index: number,
): HistoricalPriceInput[] {
  if (index === 0) {
    return rows.slice(1);
  }
  return rows.flatMap((row, rowIndex) => {
    if (rowIndex === index) {
      return [];
    }
    if (rowIndex === index - 1) {
      return [{ ...row, untilDate: rows[index].untilDate }];
    }
    return [row];
  });
}
