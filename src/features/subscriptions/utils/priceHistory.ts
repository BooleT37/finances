import dayjs, { type Dayjs } from 'dayjs';
import type Decimal from 'decimal.js';

import type { HistoricalPrice, Subscription } from '../schema';

interface SubscriptionPrices {
  cost: Decimal;
  priceHistory: HistoricalPrice[];
}

export interface PricePeriod {
  from: Dayjs;
  cost: Decimal;
}

export function getSubscriptionCostAt(
  subscription: Subscription,
  date: Dayjs,
): Decimal {
  const historical = subscription.priceHistory.find((price) =>
    price.untilDate.isAfter(date, 'day'),
  );
  return historical ? historical.cost : subscription.cost;
}

/**
 * The subscription's price on `date` when a transaction of `cost` on that date
 * doesn't match it, or null when there's nothing to offer — including dates
 * before the subscription started.
 */
export function getMismatchedSubscriptionCost(
  subscription: Subscription,
  date: Dayjs,
  cost: Decimal,
): Decimal | null {
  if (date.isBefore(subscription.firstDate, 'day')) {
    return null;
  }
  const subscriptionCost = getSubscriptionCostAt(subscription, date);
  return cost.abs().eq(subscriptionCost.abs()) ? null : subscriptionCost;
}

export function toPricePeriods(subscription: Subscription): PricePeriod[] {
  const periods: PricePeriod[] = [];
  let from = subscription.firstDate;
  for (const price of subscription.priceHistory) {
    periods.push({ from, cost: price.cost });
    from = price.untilDate;
  }
  periods.push({ from, cost: subscription.cost });
  return periods;
}

export function fromPricePeriods(periods: PricePeriod[]): SubscriptionPrices {
  const [first, ...rest] = periods;
  if (!first) {
    throw new Error('A subscription needs at least one price period');
  }
  const priceHistory: HistoricalPrice[] = [];
  let previous = first;
  for (const period of rest) {
    priceHistory.push({ cost: previous.cost, untilDate: period.from });
    previous = period;
  }
  return { cost: previous.cost, priceHistory };
}

export function arePricePeriodDatesValid(
  firstDate: Dayjs,
  untilDates: Dayjs[],
): boolean {
  return untilDates.every((date, index) =>
    date.isAfter(index === 0 ? firstDate : untilDates[index - 1], 'day'),
  );
}

/** Sets the price from `from` onwards, up to the next price change. */
export function setPriceFrom(
  subscription: Subscription,
  from: Dayjs,
  cost: Decimal,
): Subscription {
  const periods = toPricePeriods(subscription);
  insertPricePeriod(periods, {
    from: dayjs.max(from, subscription.firstDate),
    cost,
  });
  return { ...subscription, ...fromPricePeriods(periods) };
}

function insertPricePeriod(periods: PricePeriod[], period: PricePeriod) {
  const { from } = period;

  const index = periods.findIndex((existing) =>
    existing.from.isSameOrAfter(from, 'day'),
  );
  if (index === -1) {
    periods.push(period);
  } else if (periods[index].from.isSame(from, 'day')) {
    periods[index] = period;
  } else {
    periods.splice(index, 0, period);
  }
}
