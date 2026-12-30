import { useQueries } from '@tanstack/react-query';
import dayjs from 'dayjs';
import { useAtomValue } from 'jotai';
import { range } from 'ramda';

import { getTransactionsQueryOptions } from '~/features/transactions/queries';
import type { Transaction } from '~/features/transactions/schema';
import {
  selectedMonthKeyAtom,
  selectedYearAtom,
  viewModeAtom,
} from '~/stores/month';

import {
  addMonthAround,
  type AvailableSubscription,
  type DateRange,
  findDueSubscription,
  findLinkableSubscription,
} from '../utils/availableSubscription';
import { useSortedSubscriptions } from './sortedSubscriptions';

function useSelectedRange(): DateRange {
  const selectedMonth = useAtomValue(selectedMonthKeyAtom);
  const year = useAtomValue(selectedYearAtom);
  const viewMode = useAtomValue(viewModeAtom);
  const base = viewMode === 'year' ? dayjs(`${year}-01`) : dayjs(selectedMonth);
  return { start: base.startOf(viewMode), end: base.endOf(viewMode) };
}

/** Includes the neighbouring years when a payment for the range could be there. */
function useTransactionsAround(
  selectedRange: DateRange,
): Transaction[] | undefined {
  const { start, end } = addMonthAround(addMonthAround(selectedRange));
  return useQueries({
    queries: range(start.year(), end.year() + 1).map((year) =>
      getTransactionsQueryOptions(year),
    ),
    combine: (results) => {
      const years = results.flatMap(({ data }) => (data ? [data] : []));
      return years.length === results.length ? years.flat() : undefined;
    },
  });
}

/** Subscriptions due in the selected period. */
export function useAvailableSubscriptions():
  | AvailableSubscription[]
  | undefined {
  const selectedRange = useSelectedRange();
  const subscriptions = useSortedSubscriptions();
  const transactions = useTransactionsAround(selectedRange);

  if (!subscriptions || !transactions) {
    return undefined;
  }
  return subscriptions
    .filter((s) => s.active)
    .map((s) => findDueSubscription(s, selectedRange, transactions))
    .filter((item) => item !== null);
}

/** Subscriptions that a transaction of the selected period can be linked to. */
export function useLinkableSubscriptions():
  | AvailableSubscription[]
  | undefined {
  const viewMode = useAtomValue(viewModeAtom);
  const selectedRange = useSelectedRange();
  const subscriptions = useSortedSubscriptions();
  const transactions = useTransactionsAround(selectedRange);

  if (!subscriptions || !transactions) {
    return undefined;
  }
  const findSubscription =
    viewMode === 'year' ? findDueSubscription : findLinkableSubscription;
  return subscriptions
    .filter((s) => s.active)
    .map((s) => findSubscription(s, selectedRange, transactions))
    .filter((item) => item !== null);
}
