import Decimal from 'decimal.js';

import type { Category } from '~/features/categories/schema';
import type { Subscription } from '~/features/subscriptions/schema';
import type { Transaction } from '~/features/transactions/schema';
import { decimalSum } from '~/shared/utils/decimalMath';

import type { NewYearForecast } from '../schema';
import { getCountedMonths } from './finishedMonths';
import { YearActuals } from './YearActuals';

const ZERO = new Decimal(0);

/** Components of a split payment stay, since they are not part of the subscription. */
function removeSubscriptionCosts(transactions: Transaction[]): Transaction[] {
  return transactions.map((tx) =>
    tx.subscriptionId === null
      ? tx
      : { ...tx, cost: decimalSum(...tx.components.map((c) => c.cost)) },
  );
}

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
  const actuals = new YearActuals(
    removeSubscriptionCosts(lastYearTransactions),
    plannedCategories,
    getCountedMonths(lastYearTransactions, lastYear),
  );

  return plannedCategories.flatMap((category) => {
    const subcategoryIds = [...category.subcategories.map((s) => s.id), null];
    const ownForecasts = subcategoryIds.map((subcategoryId) => {
      const { monthlyAverage } =
        category.subcategories.length > 0
          ? actuals.getSubcategory(category.id, subcategoryId)
          : actuals.getCategory(category.id);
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
