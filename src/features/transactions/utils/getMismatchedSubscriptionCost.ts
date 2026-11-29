import type { Dayjs } from 'dayjs';
import type Decimal from 'decimal.js';

import type { Subscription } from '~/features/subscriptions/schema';
import { getSubscriptionCostAt } from '~/features/subscriptions/utils/priceHistory';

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
