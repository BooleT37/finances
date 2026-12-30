import { createServerFn } from '@tanstack/react-start';
import dayjs from 'dayjs';
import Decimal from 'decimal.js';

import { type Prisma } from '~/generated/prisma/client';
import { authMiddleware } from '~/middlewares/authMiddleware';
import { trackInput } from '~/middlewares/tracking/trackInput';
import { prisma } from '~/server/db';
import { adaptCost } from '~/shared/utils/adaptCost';
import { assertOwnedByProject } from '~/shared/utils/assertOwnedByProject';

import {
  type CreateSubscriptionInput,
  createSubscriptionSchema,
  type SetSubscriptionPriceFromInput,
  setSubscriptionPriceFromSchema,
  subscriptionSchema,
  type UpdateSubscriptionInput,
  updateSubscriptionSchema,
} from './schema';
import { arePricePeriodDatesValid } from './utils/priceHistory';
import {
  readSubscription,
  setSubscriptionPriceFromInTransaction,
  writePriceHistory,
} from './utils/writeSubscriptionPrices';

const subscriptionInclude = {
  category: true,
  priceHistory: { orderBy: { untilDate: 'asc' } },
} satisfies Prisma.SubscriptionInclude;

type SubscriptionWithRelations = Prisma.SubscriptionGetPayload<{
  include: typeof subscriptionInclude;
}>;

function encodeSubscription(s: SubscriptionWithRelations) {
  return subscriptionSchema.encode({
    ...s,
    cost: adaptCost(s.cost, s.category.isIncome),
    firstDate: dayjs(s.firstDate),
    priceHistory: s.priceHistory.map((price) => ({
      untilDate: dayjs(price.untilDate),
      cost: adaptCost(price.cost, s.category.isIncome),
    })),
  });
}

function assertPriceHistoryFitsFirstDate(
  firstDate: dayjs.Dayjs,
  untilDates: dayjs.Dayjs[],
) {
  if (!arePricePeriodDatesValid(firstDate, untilDates)) {
    throw new Error(
      'Price history dates must be ascending and after the first payment date',
    );
  }
}

export const fetchAllSubscriptions = createServerFn({ method: 'GET' })
  .middleware([authMiddleware])
  .handler(async ({ context }) => {
    const subscriptions = await prisma.subscription.findMany({
      where: { projectId: context.projectId },
      orderBy: { name: 'asc' },
      include: subscriptionInclude,
    });
    return subscriptions.map(encodeSubscription);
  });

export const createSubscription = createServerFn({ method: 'POST' })
  .middleware([
    authMiddleware,
    trackInput<CreateSubscriptionInput>({
      name: 'send',
      cost: 'send',
      firstDate: 'send',
    }),
  ])
  .validator((input: CreateSubscriptionInput) =>
    createSubscriptionSchema.parse(input),
  )
  .handler(async ({ data, context }) => {
    const subscription = await prisma.subscription.create({
      data: {
        name: data.name,
        cost: new Decimal(data.cost).abs(),
        period: data.period,
        firstDate: new Date(data.firstDate),
        active: data.active,
        categoryId: data.categoryId,
        subcategoryId: data.subcategoryId,
        sourceId: data.sourceId,
        projectId: context.projectId,
        createdById: context.userId,
        updatedById: context.userId,
      },
      include: subscriptionInclude,
    });
    return encodeSubscription(subscription);
  });

export const updateSubscription = createServerFn({ method: 'POST' })
  .middleware([
    authMiddleware,
    trackInput<UpdateSubscriptionInput>({
      name: 'send',
      cost: 'send',
      firstDate: 'send',
      priceHistory: { untilDate: 'send', cost: 'send' },
    }),
  ])
  .validator((input: UpdateSubscriptionInput) =>
    updateSubscriptionSchema.parse(input),
  )
  .handler(async ({ data, context }) => {
    const { id, priceHistory, ...fields } = data;
    await assertOwnedByProject(
      prisma.subscription,
      id,
      context.projectId,
      'Subscription',
    );
    const scope = {
      subscriptionId: id,
      projectId: context.projectId,
      userId: context.userId,
    };
    const firstDate = dayjs(fields.firstDate);
    const subscription = await prisma.$transaction(async (tx) => {
      if (priceHistory) {
        const parsedHistory = priceHistory.map((price) => ({
          untilDate: dayjs(price.untilDate),
          cost: new Decimal(price.cost),
        }));
        assertPriceHistoryFitsFirstDate(
          firstDate,
          parsedHistory.map((price) => price.untilDate),
        );
        await writePriceHistory(tx, scope, parsedHistory);
      } else {
        const current = await readSubscription(tx, scope);
        assertPriceHistoryFitsFirstDate(
          firstDate,
          current.priceHistory.map((price) => price.untilDate),
        );
      }
      return tx.subscription.update({
        where: { id },
        data: {
          name: fields.name,
          cost: new Decimal(fields.cost).abs(),
          period: fields.period,
          firstDate: new Date(fields.firstDate),
          active: fields.active,
          categoryId: fields.categoryId,
          subcategoryId: fields.subcategoryId,
          sourceId: fields.sourceId,
          updatedById: context.userId,
        },
        include: subscriptionInclude,
      });
    });
    return encodeSubscription(subscription);
  });

export const setSubscriptionPriceFrom = createServerFn({ method: 'POST' })
  .middleware([
    authMiddleware,
    trackInput<SetSubscriptionPriceFromInput>({
      cost: 'send',
      from: 'send',
    }),
  ])
  .validator((input: SetSubscriptionPriceFromInput) =>
    setSubscriptionPriceFromSchema.parse(input),
  )
  .handler(async ({ data, context }) => {
    await assertOwnedByProject(
      prisma.subscription,
      data.id,
      context.projectId,
      'Subscription',
    );
    const subscription = await prisma.$transaction(async (tx) => {
      await setSubscriptionPriceFromInTransaction(
        tx,
        {
          subscriptionId: data.id,
          projectId: context.projectId,
          userId: context.userId,
        },
        { from: dayjs(data.from), cost: new Decimal(data.cost) },
      );
      return tx.subscription.findUniqueOrThrow({
        where: { id: data.id },
        include: subscriptionInclude,
      });
    });
    return encodeSubscription(subscription);
  });

export const deleteSubscription = createServerFn({ method: 'POST' })
  .middleware([authMiddleware, trackInput<number>()])
  .validator((id: number) => id)
  .handler(async ({ data: id, context }) => {
    await assertOwnedByProject(
      prisma.subscription,
      id,
      context.projectId,
      'Subscription',
    );

    await prisma.$transaction(async (tx) => {
      // Composite FK can't SetNull — null the references first. A forecast
      // line item outlives the subscription that filled it in, as an ordinary
      // hand-written line. A yearly plan row outlives it under its saved name.
      await tx.expense.updateMany({
        where: { subscriptionId: id, projectId: context.projectId },
        data: { subscriptionId: null, updatedById: context.userId },
      });
      await tx.forecastLineItem.updateMany({
        where: { subscriptionId: id, projectId: context.projectId },
        data: { subscriptionId: null },
      });
      await tx.yearForecast.updateMany({
        where: { subscriptionId: id, projectId: context.projectId },
        data: { subscriptionId: null, updatedById: context.userId },
      });
      await tx.subscription.delete({ where: { id } });
    });
  });
