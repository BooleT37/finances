import { range } from 'ramda';

import { TODAY_MONTH, TODAY_YEAR } from '~/shared/utils/today';

import { makeTransaction } from '../testFactories';
import { getCountedMonths, getMissingMonths } from './finishedMonths';

const inMonths = (year: number, months: number[]) =>
  months.map((month) =>
    makeTransaction(`${year}-${String(month + 1).padStart(2, '0')}-05`, -10),
  );

describe('getCountedMonths', () => {
  it('leaves out months without transactions', () => {
    expect(getCountedMonths(inMonths(2023, [0, 5, 11]), 2023)).toEqual([
      0, 5, 11,
    ]);
  });

  it('counts a month with several transactions once', () => {
    expect(getCountedMonths(inMonths(2023, [2, 2]), 2023)).toEqual([2]);
  });

  it('leaves out the current month of the current year', () => {
    expect(
      getCountedMonths(
        inMonths(TODAY_YEAR, [TODAY_MONTH - 1, TODAY_MONTH]),
        TODAY_YEAR,
      ),
    ).toEqual([TODAY_MONTH - 1]);
  });

  it('counts nothing in a future year', () => {
    expect(
      getCountedMonths(inMonths(TODAY_YEAR + 1, [0]), TODAY_YEAR + 1),
    ).toEqual([]);
  });
});

describe('getMissingMonths', () => {
  it('returns nothing for a finished year with transactions in every month', () => {
    expect(getMissingMonths(inMonths(2023, range(0, 12)), 2023)).toEqual([]);
  });

  it('returns months without transactions', () => {
    expect(getMissingMonths(inMonths(2023, range(0, 11)), 2023)).toEqual([11]);
  });

  it('returns months that are not over yet, even with transactions', () => {
    expect(
      getMissingMonths(inMonths(TODAY_YEAR, range(0, 12)), TODAY_YEAR),
    ).toEqual(range(TODAY_MONTH, 12));
  });
});
