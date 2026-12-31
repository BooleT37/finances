import { createServerFn } from '@tanstack/react-start';
import dayjs from 'dayjs';

import type { Subscription } from '~/features/subscriptions/schema';
import type { Transaction } from '~/features/transactions/schema';
import type { Prisma } from '~/generated/prisma/client';
import { authMiddleware } from '~/middlewares/authMiddleware';
import { trackInput } from '~/middlewares/tracking/trackInput';
import { prisma } from '~/server/db';
import { adaptCost } from '~/shared/utils/adaptCost';
import { assertOwnedByProject } from '~/shared/utils/assertOwnedByProject';

import {
  type UpdateSubscriptionYearForecastInput,
  updateSubscriptionYearForecastSchema,
  type UpsertYearForecastInput,
  upsertYearForecastSchema,
  yearForecastSchema,
} from './schema';
import { buildStartingYearForecasts } from './utils/buildStartingYearForecasts';
import { getMissingMonths } from './utils/finishedMonths';

async function findYearTransactions(
  tx: Prisma.TransactionClient,
  year: number,
  projectId: string,
): Promise<Transaction[]> {
  const transactions = await tx.expense.findMany({
    where: {
      projectId,
      date: {
        gte: new Date(`${year}-01-01`),
        lt: new Date(`${year + 1}-01-01`),
      },
    },
    include: {
      category: true,
      components: { include: { category: true } },
    },
  });
  return transactions.map((transaction) => ({
    ...transaction,
    cost: adaptCost(transaction.cost, transaction.category.isIncome),
    date: dayjs(transaction.date),
    actualDate: transaction.actualDate ? dayjs(transaction.actualDate) : null,
    components: transaction.components.map((c) => ({
      ...c,
      cost: adaptCost(c.cost, c.category.isIncome),
    })),
  }));
}

async function findSubscriptions(
  tx: Prisma.TransactionClient,
  projectId: string,
): Promise<Subscription[]> {
  const subscriptions = await tx.subscription.findMany({
    where: { projectId },
    include: { category: true, priceHistory: true },
    orderBy: { name: 'asc' },
  });
  return subscriptions.map((s) => ({
    ...s,
    cost: adaptCost(s.cost, s.category.isIncome),
    firstDate: dayjs(s.firstDate),
    priceHistory: s.priceHistory.map((price) => ({
      untilDate: dayjs(price.untilDate),
      cost: adaptCost(price.cost, s.category.isIncome),
    })),
  }));
}

export const fetchYearForecasts = createServerFn({ method: 'GET' })
  .middleware([authMiddleware])
  .validator((year: number) => year)
  .handler(async ({ data: year, context }) => {
    const forecasts = await prisma.yearForecast.findMany({
      where: { year, projectId: context.projectId },
      include: { category: true },
      orderBy: { id: 'asc' },
    });
    return forecasts.map((f) =>
      yearForecastSchema.encode({
        ...f,
        monthlySum: adaptCost(f.monthlySum, f.category.isIncome),
        oneTimeSum: adaptCost(f.oneTimeSum, f.category.isIncome),
      }),
    );
  });

/** Also resets a plan that has already been started. */
export const startYearForecasts = createServerFn({ method: 'POST' })
  .middleware([authMiddleware, trackInput<number>()])
  .validator((year: number) => year)
  .handler(async ({ data: year, context }) => {
    const { projectId, userId } = context;
    const lastYear = year - 1;

    await prisma.$transaction(async (tx) => {
      const lastYearTransactions = await findYearTransactions(
        tx,
        lastYear,
        projectId,
      );
      if (getMissingMonths(lastYearTransactions, lastYear).length > 0) {
        throw new Error(
          `Cannot plan ${year} until every month of ${lastYear} is over and has transactions`,
        );
      }

      const forecasts = buildStartingYearForecasts(
        await tx.category.findMany({
          where: { projectId },
          include: { subcategories: true },
        }),
        await findSubscriptions(tx, projectId),
        lastYearTransactions,
        lastYear,
      );

      await tx.yearForecast.deleteMany({ where: { year, projectId } });
      await tx.yearForecast.createMany({
        data: forecasts.map((f) => ({
          ...f,
          year,
          monthlySum: f.monthlySum.abs(),
          oneTimeSum: f.oneTimeSum.abs(),
          projectId,
          createdById: userId,
          updatedById: userId,
        })),
      });
    });
  });

/** The row is missing when its category was added after the plan was started. */
export const upsertYearForecast = createServerFn({ method: 'POST' })
  .middleware([
    authMiddleware,
    trackInput<UpsertYearForecastInput>({
      monthlySum: 'send',
      oneTimeSum: 'send',
      comment: 'omit',
    }),
  ])
  .validator((input: UpsertYearForecastInput) =>
    upsertYearForecastSchema.parse(input),
  )
  .handler(async ({ data, context }) => {
    const key = {
      year: data.year,
      categoryId: data.categoryId,
      subcategoryId: data.subcategoryId,
      projectId: context.projectId,
    };
    const values = {
      monthlySum: data.monthlySum?.abs(),
      months: data.months,
      oneTimeSum: data.oneTimeSum?.abs(),
      comment: data.comment,
      updatedById: context.userId,
    };

    await prisma.$transaction(async (tx) => {
      const existing = await tx.yearForecast.findFirst({
        where: { ...key, subscriptionName: null },
      });
      if (existing) {
        await tx.yearForecast.update({
          where: { id: existing.id },
          data: values,
        });
      } else {
        await tx.yearForecast.create({
          data: { ...key, ...values, createdById: context.userId },
        });
      }
    });
  });

export const updateSubscriptionYearForecast = createServerFn({ method: 'POST' })
  .middleware([
    authMiddleware,
    trackInput<UpdateSubscriptionYearForecastInput>({
      monthlySum: 'send',
      oneTimeSum: 'send',
      comment: 'omit',
    }),
  ])
  .validator((input: UpdateSubscriptionYearForecastInput) =>
    updateSubscriptionYearForecastSchema.parse(input),
  )
  .handler(async ({ data, context }) => {
    await assertOwnedByProject(
      prisma.yearForecast,
      data.id,
      context.projectId,
      'YearForecast',
    );
    await prisma.yearForecast.update({
      where: { id: data.id },
      data: {
        monthlySum: data.monthlySum?.abs(),
        months: data.months,
        oneTimeSum: data.oneTimeSum?.abs(),
        comment: data.comment,
        isIncluded: data.isIncluded,
        updatedById: context.userId,
      },
    });
  });
