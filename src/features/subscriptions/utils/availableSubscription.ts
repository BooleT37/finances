import type { Dayjs } from 'dayjs';
import type Decimal from 'decimal.js';

import type { Transaction } from '~/features/transactions/schema';

import type { Subscription } from '../schema';
import { getSubscriptionCostAt } from './priceHistory';

export interface DateRange {
  start: Dayjs;
  end: Dayjs;
}

export interface AvailableSubscription {
  subscription: Subscription;
  firstDate: Dayjs;
  cost: Decimal;
  /** The transaction that paid the subscription, or null if unpaid. */
  transactionId: number | null;
}

export function addMonthAround({ start, end }: DateRange): DateRange {
  return {
    start: start.subtract(1, 'month').startOf('month'),
    end: end.add(1, 'month').endOf('month'),
  };
}

function findDueDate(
  { firstDate, period }: Subscription,
  { start, end }: DateRange,
): Dayjs | null {
  let date = firstDate;
  while (date.isBefore(start, 'day')) {
    date = date.add(period, 'month');
  }
  return date.isAfter(end, 'day') ? null : date;
}

function buildAvailableSubscription(
  subscription: Subscription,
  dueDate: Dayjs,
  paymentRange: DateRange,
  transactions: Transaction[],
): AvailableSubscription {
  const payment = transactions.findLast(
    (tx) =>
      tx.subscriptionId === subscription.id &&
      tx.date.isBetween(paymentRange.start, paymentRange.end, 'day', '[]'),
  );
  return {
    subscription,
    firstDate: dueDate,
    cost: getSubscriptionCostAt(subscription, dueDate),
    transactionId: payment?.id ?? null,
  };
}

function isMonthly(subscription: Subscription) {
  return subscription.period === 1;
}

/** The subscription's payment due in the range, or null if there's none. */
export function findDueSubscription(
  subscription: Subscription,
  range: DateRange,
  transactions: Transaction[],
): AvailableSubscription | null {
  const dueDate = findDueDate(subscription, range);
  if (!dueDate) {
    return null;
  }
  const paymentRange = isMonthly(subscription)
    ? range
    : addMonthAround({ start: dueDate, end: dueDate });
  return buildAvailableSubscription(
    subscription,
    dueDate,
    paymentRange,
    transactions,
  );
}

/**
 * The subscription's payment that a transaction of the given month can be
 * linked to, or null if there's none. Only a monthly subscription has to be
 * paid in the month it's due.
 */
export function findLinkableSubscription(
  subscription: Subscription,
  month: DateRange,
  transactions: Transaction[],
): AvailableSubscription | null {
  return findDueSubscription(
    subscription,
    isMonthly(subscription) ? month : addMonthAround(month),
    transactions,
  );
}
