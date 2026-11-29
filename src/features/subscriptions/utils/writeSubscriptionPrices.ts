import dayjs, { type Dayjs } from 'dayjs';
import type Decimal from 'decimal.js';

import type { Prisma } from '~/generated/prisma/client';
import { ISO_DATE_FORMAT } from '~/shared/constants';

import type { HistoricalPrice, Subscription } from '../schema';
import { setPriceFrom } from './priceHistory';

interface Scope {
  subscriptionId: number;
  projectId: string;
  userId: string;
}

export async function readSubscription(
  tx: Prisma.TransactionClient,
  { subscriptionId, projectId }: { subscriptionId: number; projectId: string },
): Promise<Subscription> {
  const subscription = await tx.subscription.findFirstOrThrow({
    where: { id: subscriptionId, projectId },
    include: { priceHistory: { orderBy: { untilDate: 'asc' } } },
  });
  return {
    ...subscription,
    firstDate: dayjs(subscription.firstDate),
    priceHistory: subscription.priceHistory.map((price) => ({
      untilDate: dayjs(price.untilDate),
      cost: price.cost,
    })),
  };
}

export async function writePriceHistory(
  tx: Prisma.TransactionClient,
  { subscriptionId, projectId, userId }: Scope,
  priceHistory: HistoricalPrice[],
) {
  const existing = await tx.subscriptionHistoricalPrice.findMany({
    where: { subscriptionId, projectId },
  });
  const existingByDate = new Map(
    existing.map((price) => [
      dayjs(price.untilDate).format(ISO_DATE_FORMAT),
      price,
    ]),
  );
  const nextDates = new Set(
    priceHistory.map((price) => price.untilDate.format(ISO_DATE_FORMAT)),
  );

  const removedIds = existing
    .filter(
      (price) => !nextDates.has(dayjs(price.untilDate).format(ISO_DATE_FORMAT)),
    )
    .map((price) => price.id);
  if (removedIds.length > 0) {
    await tx.subscriptionHistoricalPrice.deleteMany({
      where: { id: { in: removedIds } },
    });
  }

  for (const price of priceHistory) {
    const untilDate = price.untilDate.format(ISO_DATE_FORMAT);
    const cost = price.cost.abs();
    const current = existingByDate.get(untilDate);
    if (!current) {
      await tx.subscriptionHistoricalPrice.create({
        data: {
          subscriptionId,
          projectId,
          untilDate: new Date(untilDate),
          cost,
          createdById: userId,
          updatedById: userId,
        },
      });
    } else if (!current.cost.eq(cost)) {
      await tx.subscriptionHistoricalPrice.update({
        where: { id: current.id },
        data: { cost, updatedById: userId },
      });
    }
  }
}

export async function setSubscriptionPriceFromInTransaction(
  tx: Prisma.TransactionClient,
  scope: Scope,
  { from, cost }: { from: Dayjs; cost: Decimal },
) {
  const prices = setPriceFrom(
    await readSubscription(tx, scope),
    from,
    cost.abs(),
  );
  await writePriceHistory(tx, scope, prices.priceHistory);
  await tx.subscription.update({
    where: { id: scope.subscriptionId },
    data: { cost: prices.cost, updatedById: scope.userId },
  });
}
