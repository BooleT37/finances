import Decimal from 'decimal.js';
import { range } from 'ramda';

import type { Category } from '~/features/categories/schema';
import type { Transaction } from '~/features/transactions/schema';
import type { YearForecast } from '~/features/yearlyBudgeting/schema';
import {
  makeCategory,
  makeTransaction,
} from '~/features/yearlyBudgeting/testFactories';
import { getYearCosts } from '~/features/yearlyBudgeting/utils/yearCosts';

import {
  buildYearlyBudgetingRows,
  sumPlans,
  type YearlyBudgetingRow,
} from './buildYearlyBudgetingRows';

const names = {
  expenses: 'Расходы',
  savings: 'В сбережения',
  income: 'Доходы',
  rest: 'Остальное',
  other: 'Другое',
};

function makeForecast(
  monthlySum: number,
  overrides: Partial<YearForecast> = {},
): YearForecast {
  return {
    id: 1,
    categoryId: 1,
    subcategoryId: null,
    subscriptionId: null,
    subscriptionName: null,
    monthlySum: new Decimal(monthlySum),
    months: 12,
    oneTimeSum: new Decimal(0),
    isIncluded: true,
    comment: '',
    ...overrides,
  };
}

const netflix = makeForecast(-15, {
  id: 2,
  subscriptionId: 101,
  subscriptionName: 'Нетфликс',
});

const buildRows = (
  categories: Category[],
  forecasts: YearForecast[],
  transactions: Transaction[] = [],
) =>
  buildYearlyBudgetingRows(categories, {
    lastYearCosts: getYearCosts(transactions),
    countedMonths: range(0, 12),
    forecasts,
    names,
  });

const getNames = (rows: YearlyBudgetingRow[] | undefined) =>
  rows?.map((row) => row.name);

const category = makeCategory({ id: 1, name: 'Развлечения' });

describe('buildYearlyBudgetingRows', () => {
  it('groups categories into expenses, savings and income', () => {
    const rows = buildRows(
      [
        category,
        makeCategory({ id: 2, name: 'Копилка', type: 'TO_SAVINGS' }),
        makeCategory({ id: 3, name: 'Зарплата', isIncome: true }),
      ],
      [],
    );
    expect(rows.map((row) => [row.name, getNames(row.subRows)])).toEqual([
      ['Расходы', ['Развлечения']],
      ['В сбережения', ['Копилка']],
      ['Доходы', ['Зарплата']],
    ]);
  });

  it('totals twelve monthly sums and the one-time sum', () => {
    const [expenses] = buildRows(
      [category],
      [makeForecast(-100, { oneTimeSum: new Decimal(-50) })],
    );
    expect(expenses.plan.total.toNumber()).toBe(-1250);
  });

  it('counts the monthly sum only for the planned number of months', () => {
    const [expenses] = buildRows(
      [category],
      [makeForecast(-40, { months: 3, oneTimeSum: new Decimal(-50) })],
    );
    const row = expenses.subRows?.[0];
    expect(row?.months).toBe(3);
    expect(row?.plan.monthlySum.toNumber()).toBe(-40);
    expect(row?.plan.total.toNumber()).toBe(-170);
  });

  it('averages the monthly sums of a group over the whole year', () => {
    const [expenses] = buildRows(
      [category],
      [makeForecast(-40, { months: 3, oneTimeSum: new Decimal(-50) }), netflix],
    );
    expect(expenses.months).toBeUndefined();
    expect(expenses.plan.monthlySum.toNumber()).toBe(-25);
    expect(expenses.plan.oneTimeSum.toNumber()).toBe(-50);
    expect(expenses.plan.total.toNumber()).toBe(-350);
  });

  it('keeps a category without subscriptions as a single editable row', () => {
    const [expenses] = buildRows([category], [makeForecast(-100)]);
    const row = expenses.subRows?.[0];
    expect(row?.subRows).toBeUndefined();
    expect(row?.forecastKey).toEqual({ categoryId: 1, subcategoryId: null });
  });

  it('shows an empty editable row for a category added after the plan was started', () => {
    const [expenses] = buildRows([category], []);
    const row = expenses.subRows?.[0];
    expect(row?.plan.total.toNumber()).toBe(0);
    expect(row?.months).toBe(12);
    expect(row?.forecast).toBeUndefined();
    expect(row?.forecastKey).toEqual({ categoryId: 1, subcategoryId: null });
  });

  it('lists subscriptions and everything else under a category', () => {
    const [expenses] = buildRows([category], [makeForecast(-100), netflix]);
    const row = expenses.subRows?.[0];
    expect(getNames(row?.subRows)).toEqual(['Нетфликс', 'Другое']);
    expect(row?.plan.monthlySum.toNumber()).toBe(-115);
    expect(row?.forecastKey).toBeUndefined();
  });

  it("splits last year's spending between a subscription and everything else", () => {
    const [expenses] = buildRows(
      [category],
      [makeForecast(-100), netflix],
      [
        makeTransaction('2023-01-05', -12, { subscriptionId: 101 }),
        makeTransaction('2023-01-06', -80),
      ],
    );
    const lastYearTotals = expenses.subRows?.[0].subRows?.map((row) =>
      row.lastYear.total.toNumber(),
    );
    expect(lastYearTotals).toEqual([-12, -80]);
  });

  it('counts a subscription payment in the category it was made in', () => {
    const [expenses] = buildRows(
      [category, makeCategory({ id: 2, name: 'Подарки' })],
      [netflix],
      [
        makeTransaction('2023-01-05', -12, { subscriptionId: 101 }),
        makeTransaction('2023-01-06', -7, {
          subscriptionId: 101,
          categoryId: 2,
        }),
      ],
    );
    const [entertainment, gifts] = expenses.subRows ?? [];
    expect(entertainment.subRows?.[0].lastYear.total.toNumber()).toBe(-12);
    expect(gifts.lastYear.total.toNumber()).toBe(-7);
    expect(expenses.lastYear.total.toNumber()).toBe(-19);
  });

  it('averages last year over own months on single rows and over the year on their sum', () => {
    const [expenses] = buildRows(
      [category],
      [makeForecast(-100), netflix],
      [
        makeTransaction('2023-10-05', -12, { subscriptionId: 101 }),
        makeTransaction('2023-11-05', -12, { subscriptionId: 101 }),
        makeTransaction('2023-01-06', -60),
      ],
    );
    const row = expenses.subRows?.[0];
    const getLastYear = ({ lastYear }: YearlyBudgetingRow) => [
      lastYear.monthlyAverage.toNumber(),
      lastYear.months,
    ];
    expect(row?.subRows?.map(getLastYear)).toEqual([
      [-12, 2],
      [-60, 1],
    ]);
    expect(row && getLastYear(row)).toEqual([-7, undefined]);
  });

  it('keeps the row of a deleted subscription', () => {
    const [expenses] = buildRows(
      [category],
      [makeForecast(-100), { ...netflix, subscriptionId: null }],
      [makeTransaction('2023-01-05', -12)],
    );
    const [subscription, other] = expenses.subRows?.[0].subRows ?? [];
    expect(subscription.name).toBe('Нетфликс');
    expect(subscription.plan.monthlySum.toNumber()).toBe(-15);
    expect(subscription.lastYear.total.toNumber()).toBe(0);
    expect(other.lastYear.total.toNumber()).toBe(-12);
  });

  it('leaves an unticked subscription out of the sums but keeps its price', () => {
    const [expenses] = buildRows(
      [category],
      [makeForecast(-100), { ...netflix, isIncluded: false }],
    );
    const row = expenses.subRows?.[0];
    expect(row?.plan.monthlySum.toNumber()).toBe(-100);
    expect(row?.subRows?.[0].plan.monthlySum.toNumber()).toBe(-15);
  });

  it('puts subscriptions under their subcategory or next to the rest row', () => {
    const [expenses] = buildRows(
      [
        makeCategory({
          id: 1,
          subcategories: [
            { id: 10, name: 'Кино' },
            { id: 11, name: 'Музыка' },
          ],
        }),
      ],
      [
        { ...netflix, subcategoryId: 10 },
        { ...netflix, id: 3, subscriptionName: 'Спотифай' },
      ],
    );
    const rows = expenses.subRows?.[0].subRows;
    expect(getNames(rows)).toEqual(['Кино', 'Музыка', 'Спотифай', 'Остальное']);
    expect(getNames(rows?.[0].subRows)).toEqual(['Нетфликс', 'Другое']);
  });
});

describe('sumPlans', () => {
  it('subtracts expenses and savings from income', () => {
    const rows = buildRows(
      [
        category,
        makeCategory({ id: 2, type: 'TO_SAVINGS' }),
        makeCategory({ id: 3, isIncome: true }),
      ],
      [
        makeForecast(-100),
        makeForecast(-300, { categoryId: 2 }),
        makeForecast(2000, { categoryId: 3 }),
      ],
    );
    expect(sumPlans(rows).monthlySum.toNumber()).toBe(1600);
  });
});
