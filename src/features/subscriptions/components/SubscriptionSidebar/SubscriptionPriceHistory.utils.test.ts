import { describe, expect, it } from 'vitest';

import { removeHistoricalPrice } from './SubscriptionPriceHistory.utils';

// 10 € until 01.06, 12 € until 01.09, 14 € until 01.11.
const rows = [
  { untilDate: '2026-06-01', cost: '10' },
  { untilDate: '2026-09-01', cost: '12' },
  { untilDate: '2026-11-01', cost: '14' },
];

describe('removeHistoricalPrice', () => {
  it('gives the first price period to the next price', () => {
    expect(removeHistoricalPrice(rows, 0)).toEqual([
      { untilDate: '2026-09-01', cost: '12' },
      { untilDate: '2026-11-01', cost: '14' },
    ]);
  });

  it('gives a middle price period to the price before it', () => {
    expect(removeHistoricalPrice(rows, 1)).toEqual([
      { untilDate: '2026-09-01', cost: '10' },
      { untilDate: '2026-11-01', cost: '14' },
    ]);
  });

  it('gives the last past price period to the price before it', () => {
    expect(removeHistoricalPrice(rows, 2)).toEqual([
      { untilDate: '2026-06-01', cost: '10' },
      { untilDate: '2026-11-01', cost: '12' },
    ]);
  });
});
