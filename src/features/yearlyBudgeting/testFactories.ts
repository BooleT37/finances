import dayjs from 'dayjs';
import Decimal from 'decimal.js';

import type { Category } from '~/features/categories/schema';
import type { Subscription } from '~/features/subscriptions/schema';
import type {
  Transaction,
  TransactionComponent,
} from '~/features/transactions/schema';

export function makeCategory(overrides: Partial<Category>): Category {
  return {
    id: 1,
    name: 'Продукты',
    shortname: 'Продукты',
    type: null,
    isIncome: false,
    isContinuous: false,
    icon: null,
    subcategories: [],
    ...overrides,
  };
}

export function makeTransaction(
  date: string,
  cost: number,
  overrides: Partial<Transaction> = {},
): Transaction {
  return {
    id: 1,
    name: 'Покупка',
    cost: new Decimal(cost),
    date: dayjs(date),
    actualDate: null,
    categoryId: 1,
    subcategoryId: null,
    sourceId: null,
    subscriptionId: null,
    savingSpendingCategoryId: null,
    components: [],
    ...overrides,
  };
}

export function makeComponent(
  cost: number,
  overrides: Partial<TransactionComponent> = {},
): TransactionComponent {
  return {
    id: 1,
    name: 'Часть покупки',
    cost: new Decimal(cost),
    categoryId: 1,
    subcategoryId: null,
    ...overrides,
  };
}

export function makeSubscription(
  overrides: Partial<Subscription>,
): Subscription {
  return {
    id: 101,
    name: 'Нетфликс',
    cost: new Decimal(-12),
    period: 1,
    firstDate: dayjs('2023-01-05'),
    active: true,
    categoryId: 1,
    subcategoryId: null,
    sourceId: null,
    priceHistory: [],
    ...overrides,
  };
}
