import { makeComponent, makeTransaction } from '../testFactories';
import {
  averageOverCountedMonths,
  averageOverMonthsWithCosts,
  getYearCosts,
  sortLargestFirst,
} from './yearCosts';

describe('getYearCosts', () => {
  it('separates the components of a split payment from the rest of it', () => {
    const costs = getYearCosts([
      makeTransaction('2023-02-05', -50, {
        subscriptionId: 101,
        components: [makeComponent(-38, { categoryId: 2, subcategoryId: 20 })],
      }),
    ]);
    expect(
      costs.map(({ cost, date, ...rest }) => ({
        cost: cost.toNumber(),
        month: date.month(),
        categoryId: rest.categoryId,
        subcategoryId: rest.subcategoryId,
        subscriptionId: rest.subscriptionId,
      })),
    ).toEqual([
      {
        cost: -12,
        month: 1,
        categoryId: 1,
        subcategoryId: null,
        subscriptionId: 101,
      },
      {
        cost: -38,
        month: 1,
        categoryId: 2,
        subcategoryId: 20,
        subscriptionId: null,
      },
    ]);
  });

  it('leaves out a transaction that is fully split into components', () => {
    const costs = getYearCosts([
      makeTransaction('2023-01-05', -50, {
        components: [makeComponent(-30), makeComponent(-20)],
      }),
    ]);
    expect(costs.map(({ cost }) => cost.toNumber())).toEqual([-30, -20]);
  });
});

describe('sortLargestFirst', () => {
  it('sorts by size regardless of the sign, and equal costs by date', () => {
    const costs = getYearCosts([
      makeTransaction('2023-03-05', -12, { name: 'Март' }),
      makeTransaction('2023-01-05', -12, { name: 'Январь' }),
      makeTransaction('2023-06-05', 30, { name: 'Возврат' }),
      makeTransaction('2023-02-05', -50, { name: 'Февраль' }),
    ]);
    expect(sortLargestFirst(costs).map(({ name }) => name)).toEqual([
      'Февраль',
      'Возврат',
      'Январь',
      'Март',
    ]);
  });
});

describe('averageOverCountedMonths', () => {
  const costs = getYearCosts([
    makeTransaction('2023-01-05', -100),
    makeTransaction('2023-02-05', -50),
  ]);

  it('averages over counted months, including those without costs', () => {
    const { total, monthlyAverage } = averageOverCountedMonths(
      costs,
      [0, 1, 2],
    );
    expect(total.toNumber()).toBe(-150);
    expect(monthlyAverage.toNumber()).toBe(-50);
  });

  it('keeps months that are not counted in the total but not in the average', () => {
    const { total, monthlyAverage } = averageOverCountedMonths(costs, [0]);
    expect(total.toNumber()).toBe(-150);
    expect(monthlyAverage.toNumber()).toBe(-100);
  });

  it('returns a zero average when no months are counted', () => {
    expect(averageOverCountedMonths(costs, []).monthlyAverage.toNumber()).toBe(
      0,
    );
  });
});

describe('averageOverMonthsWithCosts', () => {
  it('averages only over months with costs, counting each month once', () => {
    const { total, monthlyAverage, months } = averageOverMonthsWithCosts(
      getYearCosts([
        makeTransaction('2023-01-05', -30),
        makeTransaction('2023-01-20', -10),
        makeTransaction('2023-07-05', -20),
      ]),
    );
    expect(total.toNumber()).toBe(-60);
    expect(monthlyAverage.toNumber()).toBe(-30);
    expect(months).toBe(2);
  });

  it('returns zeros without costs', () => {
    const { total, monthlyAverage, months } = averageOverMonthsWithCosts([]);
    expect(total.toNumber()).toBe(0);
    expect(monthlyAverage.toNumber()).toBe(0);
    expect(months).toBe(0);
  });
});
