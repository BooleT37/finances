import Decimal from 'decimal.js';
import { partition } from 'ramda';

import type { Category } from '~/features/categories/schema';
import type { Subscription } from '~/features/subscriptions/schema';
import type { Transaction } from '~/features/transactions/schema';

import type { NewYearForecast } from '../schema';
import { averageOverMonthsWithCosts, getYearCosts } from './yearCosts';

const ZERO = new Decimal(0);

function buildSubscriptionForecast(
  subscription: Subscription,
): NewYearForecast {
  const { id, name, cost, period, active, categoryId, subcategoryId } =
    subscription;
  const isYearlySubscription = period === 12;
  return {
    categoryId,
    subcategoryId,
    subscriptionId: id,
    subscriptionName: name,
    monthlySum: isYearlySubscription ? ZERO : cost,
    months: isYearlySubscription ? 12 : 12 / period,
    oneTimeSum: isYearlySubscription ? cost : ZERO,
    isIncluded: active,
  };
}

export function buildStartingYearForecasts(
  categories: Category[],
  subscriptions: Subscription[],
  lastYearTransactions: Transaction[],
): NewYearForecast[] {
  const plannedCategories = categories.filter((c) => c.type !== 'FROM_SAVINGS');
  const [costsWithoutSubscriptions, payments] = partition(
    (cost) => cost.subscriptionId === null,
    getYearCosts(lastYearTransactions),
  );
  const [activeSubscriptions, inactiveSubscriptions] = partition(
    (subscription) => subscription.active,
    subscriptions,
  );
  const plannedSubscriptions = [
    ...activeSubscriptions,
    ...inactiveSubscriptions.filter(({ id, categoryId, subcategoryId }) =>
      payments.some(
        (payment) =>
          payment.subscriptionId === id &&
          payment.categoryId === categoryId &&
          payment.subcategoryId === subcategoryId,
      ),
    ),
  ];

  return plannedCategories.flatMap((category) => {
    const subcategoryIds = [...category.subcategories.map((s) => s.id), null];
    const ownForecasts = subcategoryIds.map((subcategoryId) => {
      const { monthlyAverage, months } = averageOverMonthsWithCosts(
        costsWithoutSubscriptions.filter(
          (cost) =>
            cost.categoryId === category.id &&
            cost.subcategoryId === subcategoryId,
        ),
      );
      return {
        categoryId: category.id,
        subcategoryId,
        subscriptionId: null,
        subscriptionName: null,
        monthlySum:
          category.type === 'TO_SAVINGS'
            ? ZERO
            : monthlyAverage.toDecimalPlaces(2),
        months: months || 12,
        oneTimeSum: ZERO,
        isIncluded: true,
      };
    });
    const subscriptionForecasts = plannedSubscriptions
      .filter((s) => s.categoryId === category.id)
      .map(buildSubscriptionForecast);

    return [...subscriptionForecasts, ...ownForecasts];
  });
}
