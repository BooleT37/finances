import dayjs from 'dayjs';
import Decimal from 'decimal.js';
import { describe, expect, it } from 'vitest';

import type { Subscription } from '../schema';
import {
  arePricePeriodDatesValid,
  fromPricePeriods,
  getMismatchedSubscriptionCost,
  getSubscriptionCostAt,
  setPriceFrom,
  toPricePeriods,
} from './priceHistory';

// 10 € from 01.01, 12 € from 01.06, 15 € (current) from 01.09.
const subscription: Subscription = {
  id: 1,
  name: 'Netflix',
  cost: new Decimal(15),
  period: 1,
  firstDate: dayjs('2026-01-01'),
  active: true,
  categoryId: 1,
  subcategoryId: null,
  sourceId: null,
  priceHistory: [
    { untilDate: dayjs('2026-06-01'), cost: new Decimal(10) },
    { untilDate: dayjs('2026-09-01'), cost: new Decimal(12) },
  ],
};

const prices = ({ cost, priceHistory }: Subscription) => ({
  cost: cost.toNumber(),
  priceHistory: priceHistory.map((price) => [
    price.untilDate.format('YYYY-MM-DD'),
    price.cost.toNumber(),
  ]),
});

describe('getSubscriptionCostAt', () => {
  it('returns the past price before its end date', () => {
    expect(
      getSubscriptionCostAt(subscription, dayjs('2026-05-31')).toNumber(),
    ).toBe(10);
  });

  it('returns the next price on the end date itself', () => {
    expect(
      getSubscriptionCostAt(subscription, dayjs('2026-06-01')).toNumber(),
    ).toBe(12);
  });

  it('returns the current price after the last change', () => {
    expect(
      getSubscriptionCostAt(subscription, dayjs('2026-09-01')).toNumber(),
    ).toBe(15);
  });

  it('returns the current price when there is no history', () => {
    expect(
      getSubscriptionCostAt(
        { ...subscription, priceHistory: [] },
        dayjs('2026-03-01'),
      ).toNumber(),
    ).toBe(15);
  });
});

describe('getMismatchedSubscriptionCost', () => {
  it('returns the price on the date when the cost differs', () => {
    expect(
      getMismatchedSubscriptionCost(
        subscription,
        dayjs('2026-07-01'),
        new Decimal(13),
      )?.toNumber(),
    ).toBe(12);
  });

  it('returns null when the cost matches', () => {
    expect(
      getMismatchedSubscriptionCost(
        subscription,
        dayjs('2026-07-01'),
        new Decimal(12),
      ),
    ).toBeNull();
  });

  it('ignores the sign of the cost', () => {
    expect(
      getMismatchedSubscriptionCost(
        subscription,
        dayjs('2026-07-01'),
        new Decimal(-12),
      ),
    ).toBeNull();
  });

  it('returns null before the first date', () => {
    expect(
      getMismatchedSubscriptionCost(
        subscription,
        dayjs('2025-12-31'),
        new Decimal(99),
      ),
    ).toBeNull();
  });
});

describe('setPriceFrom', () => {
  it('splits a past period and keeps the later prices', () => {
    expect(
      prices(setPriceFrom(subscription, dayjs('2026-07-01'), new Decimal(13))),
    ).toEqual({
      cost: 15,
      priceHistory: [
        ['2026-06-01', 10],
        ['2026-07-01', 12],
        ['2026-09-01', 13],
      ],
    });
  });

  it('makes a change after the last one the current price', () => {
    expect(
      prices(setPriceFrom(subscription, dayjs('2026-10-01'), new Decimal(18))),
    ).toEqual({
      cost: 18,
      priceHistory: [
        ['2026-06-01', 10],
        ['2026-09-01', 12],
        ['2026-10-01', 15],
      ],
    });
  });

  it('replaces a change that starts on the same date', () => {
    expect(
      prices(setPriceFrom(subscription, dayjs('2026-09-01'), new Decimal(14))),
    ).toEqual({
      cost: 14,
      priceHistory: [
        ['2026-06-01', 10],
        ['2026-09-01', 12],
      ],
    });
  });

  it('replaces the first price for a date before the first date', () => {
    expect(
      prices(setPriceFrom(subscription, dayjs('2025-12-01'), new Decimal(9))),
    ).toEqual({
      cost: 15,
      priceHistory: [
        ['2026-06-01', 9],
        ['2026-09-01', 12],
      ],
    });
  });

  it('starts a history for a subscription without one', () => {
    expect(
      prices(
        setPriceFrom(
          { ...subscription, priceHistory: [] },
          dayjs('2026-04-01'),
          new Decimal(16),
        ),
      ),
    ).toEqual({ cost: 16, priceHistory: [['2026-04-01', 15]] });
  });
});

describe('toPricePeriods', () => {
  it('starts the first period on the first date and each next one at the previous end date', () => {
    expect(
      toPricePeriods(subscription).map((period) => [
        period.from.format('YYYY-MM-DD'),
        period.cost.toNumber(),
      ]),
    ).toEqual([
      ['2026-01-01', 10],
      ['2026-06-01', 12],
      ['2026-09-01', 15],
    ]);
  });
});

describe('fromPricePeriods', () => {
  it('turns periods back into the current price and history', () => {
    expect(
      prices({
        ...subscription,
        ...fromPricePeriods(toPricePeriods(subscription)),
      }),
    ).toEqual(prices(subscription));
  });

  it('throws without any periods', () => {
    expect(() => fromPricePeriods([])).toThrow();
  });
});

describe('arePricePeriodDatesValid', () => {
  it('accepts ascending dates after the first date', () => {
    expect(
      arePricePeriodDatesValid(dayjs('2026-01-01'), [
        dayjs('2026-02-01'),
        dayjs('2026-03-01'),
      ]),
    ).toBe(true);
  });

  it('rejects a date on the first date', () => {
    expect(
      arePricePeriodDatesValid(dayjs('2026-01-01'), [dayjs('2026-01-01')]),
    ).toBe(false);
  });

  it('rejects dates out of order', () => {
    expect(
      arePricePeriodDatesValid(dayjs('2026-01-01'), [
        dayjs('2026-03-01'),
        dayjs('2026-02-01'),
      ]),
    ).toBe(false);
  });

  it('rejects two changes on the same date', () => {
    expect(
      arePricePeriodDatesValid(dayjs('2026-01-01'), [
        dayjs('2026-03-01'),
        dayjs('2026-03-01'),
      ]),
    ).toBe(false);
  });
});
