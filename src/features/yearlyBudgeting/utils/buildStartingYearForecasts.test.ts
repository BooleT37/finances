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
    months: f.months,
    oneTimeSum: f.oneTimeSum.toNumber(),
  }));

const category = makeCategory({ id: 1 });

describe('buildStartingYearForecasts', () => {
  it("plans last year's monthly average, rounded to cents", () => {
    const forecasts = buildStartingYearForecasts(
      [category],
      [],
      [...everyMonth(-100), makeTransaction('2023-03-10', -50)],
    );
    expect(toSums(forecasts)).toEqual([
      {
        subcategoryId: null,
        subscription: null,
        monthlySum: -104.17,
        months: 12,
        oneTimeSum: 0,
      },
    ]);
  });

  it('keeps income positive', () => {
    const [forecast] = buildStartingYearForecasts(
      [makeCategory({ id: 1, isIncome: true })],
      [],
      everyMonth(2000),
    );
    expect(forecast.monthlySum.toNumber()).toBe(2000);
  });

  it('plans every subcategory and the rest of the category separately', () => {
    const forecasts = buildStartingYearForecasts(
      [makeCategory({ id: 1, subcategories: [{ id: 10, name: 'Рынок' }] })],
      [],
      [...everyMonth(-40, { subcategoryId: 10 }), ...everyMonth(-5)],
    );
    expect(toSums(forecasts)).toEqual([
      {
        subcategoryId: 10,
        subscription: null,
        monthlySum: -40,
        months: 12,
        oneTimeSum: 0,
      },
      {
        subcategoryId: null,
        subscription: null,
        monthlySum: -5,
        months: 12,
        oneTimeSum: 0,
      },
    ]);
  });

  it("plans last year's months and the average over them", () => {
    const [forecast] = buildStartingYearForecasts(
      [category],
      [],
      [
        makeTransaction('2023-01-05', -40),
        makeTransaction('2023-05-05', -50),
        makeTransaction('2023-05-20', -10),
      ],
    );
    expect(forecast.monthlySum.toNumber()).toBe(-50);
    expect(forecast.months).toBe(2);
  });

  it('plans twelve months for a category without transactions', () => {
    const [forecast] = buildStartingYearForecasts([category], [], []);
    expect(forecast.monthlySum.toNumber()).toBe(0);
    expect(forecast.months).toBe(12);
  });

  it("plans no sum for savings, but keeps last year's months", () => {
    const [forecast] = buildStartingYearForecasts(
      [makeCategory({ id: 1, type: 'TO_SAVINGS' })],
      [],
      everyMonth(-300).slice(1),
    );
    expect(forecast.monthlySum.toNumber()).toBe(0);
    expect(forecast.months).toBe(11);
  });

  it('skips spending from savings', () => {
    expect(
      buildStartingYearForecasts(
        [makeCategory({ id: 1, type: 'FROM_SAVINGS' })],
        [],
        everyMonth(-300),
      ),
    ).toEqual([]);
  });

  describe('subscriptions', () => {
    it('plans the current price and takes payments out of the average', () => {
      const forecasts = buildStartingYearForecasts(
        [category],
        [makeSubscription({ id: 101, cost: new Decimal(-15) })],
        [...everyMonth(-100), ...everyMonth(-12, { subscriptionId: 101 })],
      );
      expect(toSums(forecasts)).toEqual([
        {
          subcategoryId: null,
          subscription: 'Нетфликс',
          monthlySum: -15,
          months: 12,
          oneTimeSum: 0,
        },
        {
          subcategoryId: null,
          subscription: null,
          monthlySum: -100,
          months: 12,
          oneTimeSum: 0,
        },
      ]);
    });

    it.each([
      { period: 3, months: 4 },
      { period: 6, months: 2 },
    ])(
      'plans the full price of a payment every $period months for $months months',
      ({ period, months }) => {
        const [forecast] = buildStartingYearForecasts(
          [category],
          [makeSubscription({ period, cost: new Decimal(-55.08) })],
          [],
        );
        expect(forecast.monthlySum.toNumber()).toBe(-55.08);
        expect(forecast.months).toBe(months);
        expect(forecast.oneTimeSum.toNumber()).toBe(0);
      },
    );

    it('plans a yearly price as a one-time sum', () => {
      const [forecast] = buildStartingYearForecasts(
        [category],
        [makeSubscription({ period: 12, cost: new Decimal(-36) })],
        [],
      );
      expect(forecast.monthlySum.toNumber()).toBe(0);
      expect(forecast.months).toBe(12);
      expect(forecast.oneTimeSum.toNumber()).toBe(-36);
    });

    it('adds inactive subscriptions paid last year after the active ones, excluded', () => {
      const forecasts = buildStartingYearForecasts(
        [category],
        [
          makeSubscription({ id: 101, name: 'Амедиатека', active: false }),
          makeSubscription({ id: 102, name: 'Нетфликс' }),
        ],
        everyMonth(-12, { subscriptionId: 101 }).slice(0, 2),
      );
      expect(
        forecasts.map((f) => [
          f.subscriptionName,
          f.isIncluded,
          f.monthlySum.toNumber(),
          f.months,
        ]),
      ).toEqual([
        ['Нетфликс', true, -12, 12],
        ['Амедиатека', false, -12, 12],
        [null, true, 0, 12],
      ]);
    });

    it('skips an inactive subscription without payments last year', () => {
      const forecasts = buildStartingYearForecasts(
        [category],
        [makeSubscription({ id: 101, active: false })],
        everyMonth(-12, { subscriptionId: 102 }),
      );
      expect(forecasts.map((f) => f.subscriptionName)).toEqual([null]);
    });

    it('skips an inactive subscription paid only in another category', () => {
      const forecasts = buildStartingYearForecasts(
        [category, makeCategory({ id: 2 })],
        [makeSubscription({ id: 101, active: false })],
        everyMonth(-12, { subscriptionId: 101, categoryId: 2 }),
      );
      expect(forecasts.map((f) => f.subscriptionName)).toEqual([null, null]);
    });

    it('keeps components of a split payment in the average', () => {
      const [forecast] = buildStartingYearForecasts(
        [category],
        [],
        everyMonth(-50, {
          subscriptionId: 101,
          components: [makeComponent(-38)],
        }),
      );
      expect(forecast.monthlySum.toNumber()).toBe(-38);
    });
  });
});
