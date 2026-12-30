import dayjs from 'dayjs';
import Decimal from 'decimal.js';
import { describe, expect, it } from 'vitest';

import type { Transaction } from '~/features/transactions/schema';

import type { Subscription } from '../schema';
import {
  findDueSubscription,
  findLinkableSubscription,
} from './availableSubscription';

const makeSubscription = (firstDate: string, period: number): Subscription => ({
  id: 1,
  name: 'Страховка',
  cost: new Decimal(-168.5),
  period,
  firstDate: dayjs(firstDate),
  active: true,
  categoryId: 1,
  subcategoryId: null,
  sourceId: null,
  priceHistory: [],
});

const makePayment = (date: string, subscriptionId = 1): Transaction => ({
  id: 100,
  name: '',
  cost: new Decimal(-168.5),
  date: dayjs(date),
  actualDate: null,
  categoryId: 1,
  subcategoryId: null,
  sourceId: null,
  subscriptionId,
  savingSpendingCategoryId: null,
  components: [],
});

const month = (value: string) => ({
  start: dayjs(value).startOf('month'),
  end: dayjs(value).endOf('month'),
});

const yearly = makeSubscription('2022-04-02', 12);
const quarterly = makeSubscription('2022-02-01', 3);
const monthly = makeSubscription('2022-01-15', 1);

const getLinkableDate = (subscription: Subscription, monthValue: string) =>
  findLinkableSubscription(
    subscription,
    month(monthValue),
    [],
  )?.firstDate.format('YYYY-MM-DD');

describe('findLinkableSubscription', () => {
  it.each(['2026-03', '2026-04', '2026-05'])(
    'offers a yearly subscription due in April to a payment in %s',
    (value) => {
      expect(getLinkableDate(yearly, value)).toBe('2026-04-02');
    },
  );

  it.each(['2026-02', '2026-06'])(
    'does not offer it to a payment in %s',
    (value) => {
      expect(getLinkableDate(yearly, value)).toBeUndefined();
    },
  );

  it('offers a subscription to a payment made before its first date', () => {
    expect(getLinkableDate(makeSubscription('2026-04-02', 12), '2026-03')).toBe(
      '2026-04-02',
    );
  });

  it('gives every month of a quarterly subscription exactly one due date', () => {
    expect(
      ['2026-03', '2026-04', '2026-05', '2026-06', '2026-07'].map((value) =>
        getLinkableDate(quarterly, value),
      ),
    ).toEqual([
      '2026-02-01',
      '2026-05-01',
      '2026-05-01',
      '2026-05-01',
      '2026-08-01',
    ]);
  });

  it('offers a monthly subscription only for its own month', () => {
    expect(getLinkableDate(monthly, '2026-03')).toBe('2026-03-15');
    expect(
      getLinkableDate(makeSubscription('2026-04-02', 1), '2026-03'),
    ).toBeUndefined();
  });

  it('is already paid by a payment in another month around the due date', () => {
    expect(
      findLinkableSubscription(yearly, month('2026-05'), [
        makePayment('2026-03-30'),
      ])?.transactionId,
    ).toBe(100);
  });
});

describe('findDueSubscription', () => {
  const getPaymentId = (
    subscription: Subscription,
    monthValue: string,
    payment: Transaction,
  ) =>
    findDueSubscription(subscription, month(monthValue), [payment])
      ?.transactionId;

  it('has nothing due in the months around the due date', () => {
    expect(findDueSubscription(yearly, month('2026-03'), [])).toBeNull();
    expect(findDueSubscription(yearly, month('2026-05'), [])).toBeNull();
  });

  it.each(['2026-03-01', '2026-04-15', '2026-05-31'])(
    'is paid by a payment on %s',
    (date) => {
      expect(getPaymentId(yearly, '2026-04', makePayment(date))).toBe(100);
    },
  );

  it.each(['2026-02-28', '2026-06-01', '2025-04-02'])(
    'is not paid by a payment on %s',
    (date) => {
      expect(getPaymentId(yearly, '2026-04', makePayment(date))).toBeNull();
    },
  );

  it('is not paid by a payment of another subscription', () => {
    expect(
      getPaymentId(yearly, '2026-04', makePayment('2026-04-02', 2)),
    ).toBeNull();
  });

  it('is paid by a payment made at the end of the previous year', () => {
    expect(
      getPaymentId(
        makeSubscription('2022-01-02', 12),
        '2026-01',
        makePayment('2025-12-30'),
      ),
    ).toBe(100);
  });

  it('needs a payment in the same month when the subscription is monthly', () => {
    expect(
      getPaymentId(monthly, '2026-04', makePayment('2026-03-31')),
    ).toBeNull();
  });
});
