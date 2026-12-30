import Decimal from 'decimal.js';
import { range } from 'ramda';

import type { NewYearForecast } from '../schema';
import {
  makeCategory,
  makeComponent,
  makeSubscription,
  makeTransaction,
} from '../testFactories';
import { buildStartingYearForecasts } from './buildStartingYearForecasts';

const everyMonth = (
  cost: number,
  overrides: Parameters<typeof makeTransaction>[2] = {},
) =>
  range(1, 13).map((month) =>
    makeTransaction(
      `2023-${String(month).padStart(2, '0')}-05`,
      cost,
      overrides,
    ),
  );

const toSums = (forecasts: NewYearForecast[]) =>
  forecasts.map((f) => ({
    subcategoryId: f.subcategoryId,
    subscription: f.subscriptionName,
    monthlySum: f.monthlySum.toNumber(),
    oneTimeSum: f.oneTimeSum.toNumber(),
  }));

const category = makeCategory({ id: 1 });

describe('buildStartingYearForecasts', () => {
  it("plans last year's monthly average, rounded to cents", () => {
    const forecasts = buildStartingYearForecasts(
      [category],
      [],
      [...everyMonth(-100), makeTransaction('2023-03-10', -50)],
      2023,
    );
    expect(toSums(forecasts)).toEqual([
      {
        subcategoryId: null,
        subscription: null,
        monthlySum: -104.17,
        oneTimeSum: 0,
      },
    ]);
  });

  it('keeps income positive', () => {
    const [forecast] = buildStartingYearForecasts(
      [makeCategory({ id: 1, isIncome: true })],
      [],
      everyMonth(2000),
      2023,
    );
    expect(forecast.monthlySum.toNumber()).toBe(2000);
  });

  it('plans every subcategory and the rest of the category separately', () => {
    const forecasts = buildStartingYearForecasts(
      [makeCategory({ id: 1, subcategories: [{ id: 10, name: 'Рынок' }] })],
      [],
      [...everyMonth(-40, { subcategoryId: 10 }), ...everyMonth(-5)],
      2023,
    );
    expect(toSums(forecasts)).toEqual([
      { subcategoryId: 10, subscription: null, monthlySum: -40, oneTimeSum: 0 },
      {
        subcategoryId: null,
        subscription: null,
        monthlySum: -5,
        oneTimeSum: 0,
      },
    ]);
  });

  it('plans nothing for savings', () => {
    const [forecast] = buildStartingYearForecasts(
      [makeCategory({ id: 1, type: 'TO_SAVINGS' })],
      [],
      everyMonth(-300),
      2023,
    );
    expect(forecast.monthlySum.toNumber()).toBe(0);
  });

  it('skips spending from savings', () => {
    expect(
      buildStartingYearForecasts(
        [makeCategory({ id: 1, type: 'FROM_SAVINGS' })],
        [],
        everyMonth(-300),
        2023,
      ),
    ).toEqual([]);
  });

  describe('subscriptions', () => {
    it('plans the current price and takes payments out of the average', () => {
      const forecasts = buildStartingYearForecasts(
        [category],
        [makeSubscription({ id: 101, cost: new Decimal(-15) })],
        [...everyMonth(-100), ...everyMonth(-12, { subscriptionId: 101 })],
        2023,
      );
      expect(toSums(forecasts)).toEqual([
        {
          subcategoryId: null,
          subscription: 'Нетфликс',
          monthlySum: -15,
          oneTimeSum: 0,
        },
        {
          subcategoryId: null,
          subscription: null,
          monthlySum: -100,
          oneTimeSum: 0,
        },
      ]);
    });

    it('spreads a quarterly price over the months', () => {
      const [forecast] = buildStartingYearForecasts(
        [category],
        [makeSubscription({ period: 3, cost: new Decimal(-55.08) })],
        [],
        2023,
      );
      expect(forecast.monthlySum.toNumber()).toBe(-18.36);
      expect(forecast.oneTimeSum.toNumber()).toBe(0);
    });

    it('plans a yearly price as a one-time sum', () => {
      const [forecast] = buildStartingYearForecasts(
        [category],
        [makeSubscription({ period: 12, cost: new Decimal(-36) })],
        [],
        2023,
      );
      expect(forecast.monthlySum.toNumber()).toBe(0);
      expect(forecast.oneTimeSum.toNumber()).toBe(-36);
    });

    it('plans neither an inactive subscription nor its payments', () => {
      const forecasts = buildStartingYearForecasts(
        [category],
        [makeSubscription({ id: 101, active: false })],
        everyMonth(-12, { subscriptionId: 101 }),
        2023,
      );
      expect(toSums(forecasts)).toEqual([
        {
          subcategoryId: null,
          subscription: null,
          monthlySum: 0,
          oneTimeSum: 0,
        },
      ]);
    });

    it('keeps components of a split payment in the average', () => {
      const [forecast] = buildStartingYearForecasts(
        [category],
        [],
        everyMonth(-50, {
          subscriptionId: 101,
          components: [makeComponent(-38)],
        }),
        2023,
      );
      expect(forecast.monthlySum.toNumber()).toBe(-38);
    });
  });
});
