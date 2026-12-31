import Decimal from 'decimal.js';

import type { Category } from '~/features/categories/schema';
import type { Subscription } from '~/features/subscriptions/schema';
import type { Transaction } from '~/features/transactions/schema';

import type { NewYearForecast } from '../schema';
import { getCountedMonths } from './finishedMonths';
import { averageOverCountedMonths, getYearCosts } from './yearCosts';

const ZERO = new Decimal(0);

function buildSubscriptionForecast(
  subscription: Subscription,
): NewYearForecast {
  const { id, name, cost, period, categoryId, subcategoryId } = subscription;
  const isYearlySubscription = period === 12;
  return {
    categoryId,
    subcategoryId,
    subscriptionId: id,
    subscriptionName: name,
    monthlySum: isYearlySubscription
      ? ZERO
      : cost.dividedBy(period).toDecimalPlaces(2),
    oneTimeSum: isYearlySubscription ? cost : ZERO,
  };
}

export function buildStartingYearForecasts(
  categories: Category[],
  subscriptions: Subscription[],
  lastYearTransactions: Transaction[],
  lastYear: number,
): NewYearForecast[] {
  const plannedCategories = categories.filter((c) => c.type !== 'FROM_SAVINGS');
  const countedMonths = getCountedMonths(lastYearTransactions, lastYear);
  const costsWithoutSubscriptions = getYearCosts(lastYearTransactions).filter(
    (cost) => cost.subscriptionId === null,
  );

  return plannedCategories.flatMap((category) => {
    const subcategoryIds = [...category.subcategories.map((s) => s.id), null];
    const ownForecasts = subcategoryIds.map((subcategoryId) => {
      const { monthlyAverage } = averageOverCountedMonths(
        costsWithoutSubscriptions.filter(
          (cost) =>
            cost.categoryId === category.id &&
            cost.subcategoryId === subcategoryId,
        ),
        countedMonths,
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
        oneTimeSum: ZERO,
      };
    });
    const subscriptionForecasts = subscriptions
      .filter((s) => s.active && s.categoryId === category.id)
      .map(buildSubscriptionForecast);

    return [...subscriptionForecasts, ...ownForecasts];
  });
}
