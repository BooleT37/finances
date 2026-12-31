import type { Locator, Page } from '@playwright/test';

import { TODAY_YEAR } from '../../src/shared/utils/today';
import { testPrisma } from './db/client';
import { expect, type SeedData, test } from './fixtures';
import { expandRow, getRow } from './budgeting/budgeting.spec.utils';

type YearlyColumn =
  | 'lastYearAverage'
  | 'lastYearMonths'
  | 'lastYearTotal'
  | 'plan-isIncluded'
  | 'plan-monthlySum'
  | 'plan-months'
  | 'plan-oneTimeSum'
  | 'plan-total'
  | 'comment';

const LAST_YEAR = TODAY_YEAR - 1;

const getCell = (row: Locator, column: YearlyColumn) =>
  row.locator(`[data-testing-column="${column}"]`);

async function editCell(row: Locator, column: YearlyColumn, value: string) {
  await getCell(row, column).click();
  const input = getCell(row, column).locator('input');
  await expect(input).toBeFocused();
  await input.fill(value);
  await input.press('Enter');
}

async function openYearView(page: Page) {
  await page.goto('/budgeting');
  await page
    .getByRole('button', { name: String(TODAY_YEAR) })
    .first()
    .click();
  await page.getByRole('button', { name: 'Переключить на год' }).click();
  await page.keyboard.press('Escape');
}

async function createMonthlySpending(
  { projectId, categoryIds, subscriptionIds }: SeedData,
  months: number[],
) {
  await testPrisma.expense.createMany({
    data: months.flatMap((month) => {
      const date = new Date(Date.UTC(LAST_YEAR, month, 5, 12));
      const shared = { date, projectId, categoryId: categoryIds.развлечения };
      return [
        { ...shared, name: 'Кино', cost: 100 },
        {
          ...shared,
          name: 'Netflix',
          cost: 12,
          subscriptionId: subscriptionIds.нетфликс,
        },
      ];
    }),
  });
}

async function createPlan({
  projectId,
  categoryIds,
  subscriptionIds,
}: SeedData) {
  const shared = {
    year: TODAY_YEAR,
    projectId,
    categoryId: categoryIds.развлечения,
  };
  await testPrisma.yearForecast.createMany({
    data: [
      { ...shared, monthlySum: 100 },
      {
        ...shared,
        monthlySum: 15.99,
        subscriptionId: subscriptionIds.нетфликс,
        subscriptionName: 'Netflix',
      },
    ],
  });
}

test.describe('Yearly budgeting', () => {
  test('starts a plan once every month of last year has transactions', async ({
    page,
    seedData,
  }) => {
    await createMonthlySpending(seedData, [0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10]);
    await openYearView(page);

    const startButton = page
      .getByRole('columnheader', { name: `Факт ${LAST_YEAR}` })
      .getByRole('button', { name: `Начать планирование ${TODAY_YEAR}` });
    const развлеченияRow = getRow(page, 'Развлечения');
    await expect(startButton).toBeDisabled();
    await expect(page.getByText('Пока не хватает')).toHaveCount(0);
    await startButton.hover();
    await expect(page.getByRole('tooltip')).toContainText(
      'Пока не хватает: декабрь',
    );
    await expect(getCell(развлеченияRow, 'lastYearTotal')).toHaveText(
      '-€1 232.00',
    );
    await expect(getCell(развлеченияRow, 'lastYearMonths')).toHaveText('11');
    await expect(getCell(развлеченияRow, 'lastYearAverage')).toHaveText(
      '-€112.00',
    );
    await expect(getCell(развлеченияRow, 'plan-total')).toHaveCount(0);

    await createMonthlySpending(seedData, [11]);
    await page.reload();
    await startButton.click();

    await expect(startButton).toHaveCount(0);

    // Average without the subscription payments (100) + current price (15.99)
    await expect(getCell(развлеченияRow, 'plan-monthlySum')).toHaveText(
      '-€115.99',
    );
    await expect(getCell(развлеченияRow, 'plan-total')).toHaveText(
      '-€1 391.88',
    );
    await expandRow(развлеченияRow);
    await expect(
      getCell(getRow(page, 'Netflix'), 'plan-monthlySum'),
    ).toHaveText('-€15.99');
    await expect(getCell(getRow(page, 'Другое'), 'plan-monthlySum')).toHaveText(
      '-€100.00',
    );

    const forecasts = await testPrisma.yearForecast.findMany();
    expect(new Set(forecasts.map((f) => f.createdById))).toEqual(
      new Set([seedData.userId]),
    );
  });

  test("starts a plan with last year's months and paid inactive subscriptions", async ({
    page,
    seedData,
  }) => {
    const { projectId, categoryIds, subcategoryIds, subscriptionIds } =
      seedData;
    await createMonthlySpending(
      seedData,
      [0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11],
    );
    const inMonth = (month: number) => ({
      date: new Date(Date.UTC(LAST_YEAR, month, 5, 12)),
      projectId,
    });
    const рынок = {
      name: 'Рынок',
      categoryId: categoryIds.продукты,
      subcategoryId: subcategoryIds.рынок,
    };
    const кинопоиск = {
      name: 'Кинопоиск',
      cost: 180,
      categoryId: categoryIds.развлечения,
      subscriptionId: subscriptionIds.кинопоиск,
    };
    await testPrisma.expense.createMany({
      data: [
        { ...inMonth(2), ...рынок, cost: 40 },
        { ...inMonth(6), ...рынок, cost: 60 },
        { ...inMonth(0), ...кинопоиск },
        { ...inMonth(1), ...кинопоиск },
      ],
    });
    await openYearView(page);
    await page
      .getByRole('button', { name: `Начать планирование ${TODAY_YEAR}` })
      .click();

    await expandRow(getRow(page, 'Продукты'));
    const рынокRow = getRow(page, 'Рынок');
    await expect(getCell(рынокRow, 'lastYearAverage')).toHaveText('-€50.00');
    await expect(getCell(рынокRow, 'lastYearMonths')).toHaveText('2');
    await expect(getCell(рынокRow, 'plan-monthlySum')).toHaveText('-€50.00');
    await expect(getCell(рынокRow, 'plan-months')).toHaveText('2');
    await expect(getCell(рынокRow, 'plan-total')).toHaveText('-€100.00');

    const quarterlyRow = getRow(page, 'Яндекс Плюс');
    await expect(getCell(quarterlyRow, 'plan-monthlySum')).toHaveText(
      '-€169.00',
    );
    await expect(getCell(quarterlyRow, 'plan-months')).toHaveText('4');

    // The current price of the inactive subscription is out of the totals
    const развлеченияRow = getRow(page, 'Развлечения');
    await expandRow(развлеченияRow);
    const inactiveRow = getRow(page, 'Кинопоиск');
    const inactiveCheckbox = getCell(inactiveRow, 'plan-isIncluded').getByRole(
      'checkbox',
    );
    await expect(getCell(inactiveRow, 'lastYearTotal')).toHaveText('-€360.00');
    await expect(getCell(inactiveRow, 'lastYearMonths')).toHaveText('2');
    await expect(getCell(inactiveRow, 'plan-monthlySum')).toHaveText(
      '-€199.00',
    );
    await expect(inactiveCheckbox).not.toBeChecked();
    await expect(getCell(развлеченияRow, 'plan-monthlySum')).toHaveText(
      '-€115.99',
    );
    await inactiveCheckbox.click();
    await expect(getCell(развлеченияRow, 'plan-monthlySum')).toHaveText(
      '-€314.99',
    );
  });

  test('edits amounts, comments and subscriptions, then resets them', async ({
    page,
    seedData,
  }) => {
    await createMonthlySpending(
      seedData,
      [0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11],
    );
    await createPlan(seedData);
    await openYearView(page);

    const развлеченияRow = getRow(page, 'Развлечения');
    const netflixRow = getRow(page, 'Netflix');
    const другоеRow = getRow(page, 'Другое');
    const netflixCheckbox = getCell(netflixRow, 'plan-isIncluded').getByRole(
      'checkbox',
      {
        name: 'Учитывать Netflix в плане',
      },
    );
    await expandRow(развлеченияRow);

    await editCell(другоеRow, 'plan-monthlySum', '1500.5');
    await expect(getCell(другоеRow, 'plan-monthlySum')).toHaveText(
      '-€1 500.50',
    );
    await editCell(другоеRow, 'plan-oneTimeSum', '60');
    await expect(getCell(другоеRow, 'plan-total')).toHaveText('-€18 066.00');
    await editCell(netflixRow, 'plan-monthlySum', '20');
    await expect(getCell(развлеченияRow, 'plan-monthlySum')).toHaveText(
      '-€1 520.50',
    );
    await editCell(netflixRow, 'comment', 'отменить в мае');
    await expect(getCell(netflixRow, 'comment')).toHaveText('отменить в мае');

    // Escape discards what was typed
    await getCell(другоеRow, 'plan-monthlySum').click();
    const input = getCell(другоеRow, 'plan-monthlySum').locator('input');
    await expect(input).toBeFocused();
    await input.fill('7');
    await input.press('Escape');
    await expect(getCell(другоеRow, 'plan-monthlySum')).toHaveText(
      '-€1 500.50',
    );

    // Rows that sum up others can't be edited
    await getCell(развлеченияRow, 'plan-monthlySum').click();
    await expect(развлеченияRow.locator('input')).toHaveCount(0);

    // Unticked subscription leaves the totals but keeps its price
    await netflixCheckbox.click();
    await expect(getCell(развлеченияRow, 'plan-monthlySum')).toHaveText(
      '-€1 500.50',
    );
    await expect(getCell(netflixRow, 'plan-monthlySum')).toHaveText('-€20.00');
    const crossedOut = /line-through/;
    for (const column of [
      'plan-monthlySum',
      'plan-months',
      'plan-oneTimeSum',
      'plan-total',
    ] as const) {
      await expect(getCell(netflixRow, column)).toHaveCSS(
        'text-decoration',
        crossedOut,
      );
    }
    for (const column of ['lastYearTotal', 'comment'] as const) {
      await expect(getCell(netflixRow, column)).not.toHaveCSS(
        'text-decoration',
        crossedOut,
      );
    }

    // A subcategory without a plan row gets one
    await expandRow(getRow(page, 'Зарплата'));
    await editCell(getRow(page, 'Основная'), 'plan-monthlySum', '2000');
    await expect(getCell(getRow(page, 'Доходы'), 'plan-total')).toHaveText(
      '€24 000.00',
    );

    await page.reload();
    await expandRow(развлеченияRow);
    await expect(getCell(развлеченияRow, 'plan-total')).toHaveText(
      '-€18 066.00',
    );
    await expect(getCell(netflixRow, 'comment')).toHaveText('отменить в мае');
    await expect(netflixCheckbox).not.toBeChecked();
    const edited = await testPrisma.yearForecast.findFirstOrThrow({
      where: { subscriptionId: seedData.subscriptionIds.нетфликс },
    });
    expect(edited.updatedById).toBe(seedData.userId);

    const resetButton = page
      .getByRole('columnheader', { name: `План ${TODAY_YEAR}` })
      .getByRole('button', { name: 'Сбросить данные' });
    const dialog = page.getByRole('dialog');
    await resetButton.click();
    await dialog.getByRole('button', { name: 'Отмена' }).click();
    await expect(dialog).toBeHidden();
    await expect(getCell(netflixRow, 'comment')).toHaveText('отменить в мае');

    await resetButton.click();
    await dialog.getByRole('button', { name: 'Сбросить' }).click();
    await expect(getCell(развлеченияRow, 'plan-total')).toHaveText(
      '-€1 391.88',
    );
    await expect(getCell(netflixRow, 'comment')).toHaveText('');
    await expect(netflixCheckbox).toBeChecked();
  });

  test('plans monthly amounts for a part of the year', async ({
    page,
    seedData,
  }) => {
    await createPlan(seedData);
    await openYearView(page);

    const развлеченияRow = getRow(page, 'Развлечения');
    const netflixRow = getRow(page, 'Netflix');
    const другоеRow = getRow(page, 'Другое');
    await expandRow(развлеченияRow);
    await expect(getCell(другоеRow, 'plan-months')).toHaveText('12');
    await expect(getCell(развлеченияRow, 'plan-months')).toHaveText('');

    await editCell(другоеRow, 'plan-months', '3');
    await expect(getCell(другоеRow, 'plan-total')).toHaveText('-€300.00');
    await editCell(netflixRow, 'plan-months', '11');
    await expect(getCell(netflixRow, 'plan-total')).toHaveText('-€175.89');
    await expect(getCell(развлеченияRow, 'plan-total')).toHaveText('-€475.89');
    await expect(getCell(развлеченияRow, 'plan-monthlySum')).toHaveText(
      '-€39.66',
    );

    await page.reload();
    await expandRow(развлеченияRow);
    await expect(getCell(другоеRow, 'plan-months')).toHaveText('3');
    await expect(getCell(netflixRow, 'plan-months')).toHaveText('11');

    // More than a year is cut to 12, and an empty value restores the default
    await editCell(другоеRow, 'plan-months', '20');
    await expect(getCell(другоеRow, 'plan-total')).toHaveText('-€1 200.00');
    await editCell(netflixRow, 'plan-months', '');
    await expect(getCell(netflixRow, 'plan-total')).toHaveText('-€191.88');
  });

  test('restores the old value when saving fails', async ({
    page,
    seedData,
  }) => {
    await createPlan(seedData);
    await openYearView(page);
    await expandRow(getRow(page, 'Развлечения'));
    await page.route('**/*', (route) =>
      route.request().method() === 'POST' ? route.abort() : route.continue(),
    );

    const другоеRow = getRow(page, 'Другое');
    await editCell(другоеRow, 'plan-monthlySum', '9');
    await expect(
      page.getByText('Не удалось сохранить изменение'),
    ).toBeVisible();
    await expect(getCell(другоеRow, 'plan-monthlySum')).toHaveText('-€100.00');

    const checkbox = page.getByRole('checkbox', {
      name: 'Учитывать Netflix в плане',
    });
    await checkbox.click();
    await expect(page.getByText('Не удалось сохранить изменение')).toHaveCount(
      2,
    );
    await expect(checkbox).toBeChecked();
  });

  test('keeps the plan of a deleted subscription', async ({
    page,
    seedData,
  }) => {
    await createPlan(seedData);
    await page.goto('/settings/subscriptions');
    await getRow(page, 'Netflix')
      .getByRole('button', { name: 'Удалить' })
      .click();
    await page
      .getByRole('dialog')
      .getByRole('button', { name: 'Удалить' })
      .click();
    await expect
      .poll(() =>
        testPrisma.subscription.count({
          where: { id: seedData.subscriptionIds.нетфликс },
        }),
      )
      .toBe(0);

    await openYearView(page);
    await expandRow(getRow(page, 'Развлечения'));
    await expect(
      getCell(getRow(page, 'Netflix'), 'plan-monthlySum'),
    ).toHaveText('-€15.99');
  });

  test('lists what the totals of last year are made of', async ({
    page,
    seedData,
  }) => {
    const { projectId, categoryIds } = seedData;
    await createMonthlySpending(
      seedData,
      [0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11],
    );
    await testPrisma.expense.create({
      data: {
        name: 'Поход в парк',
        cost: 80,
        date: new Date(Date.UTC(LAST_YEAR, 5, 10, 12)),
        projectId,
        categoryId: categoryIds.развлечения,
        components: {
          create: [
            {
              name: 'Мороженое',
              cost: 30,
              categoryId: categoryIds.продукты,
            },
          ],
        },
      },
    });
    await openYearView(page);

    const popup = page.getByRole('dialog').filter({ hasText: 'Транзакции' });
    await getCell(getRow(page, 'Развлечения'), 'lastYearTotal')
      .getByText('-€1 394.00')
      .hover();
    await expect(popup).toContainText('Транзакции: 25');
    // Equal costs go by date, the smaller ones are hidden
    await expect(popup).toContainText(
      /05\.01\.2023.*05\.02\.2023.*05\.12\.2023/s,
    );
    await expect(popup.getByText('Netflix')).toHaveCount(0);
    await popup.getByRole('button', { name: 'Показать ещё 13' }).click();
    await expect(popup.getByText('Netflix')).toHaveCount(12);
    await expect(popup).toContainText('Поход в парк-€50.00');

    await getCell(getRow(page, 'Расходы'), 'lastYearTotal')
      .getByText('-€1 424.00')
      .hover();
    await expect(
      page.getByRole('dialog').filter({ hasText: 'Категории' }),
    ).toHaveText('Категории: 2Развлечения-€1 394.00Продукты-€30.00');
  });

  test('shows in which months of last year there were transactions', async ({
    page,
    seedData,
  }) => {
    await createMonthlySpending(seedData, [0, 2]);
    await openYearView(page);

    const развлеченияRow = getRow(page, 'Развлечения');
    await getCell(развлеченияRow, 'lastYearMonths').getByText('2').hover();
    const popup = page.getByRole('dialog').filter({ hasText: 'По месяцам' });
    await expect(popup).toContainText(
      'январь-€112.00февраль€0.00март-€112.00апрель€0.00',
    );
    await expect(popup).toContainText('декабрь€0.00');

    const getColor = (month: string) =>
      popup
        .getByText(month, { exact: true })
        .evaluate((element) => getComputedStyle(element).color);
    expect(await getColor('март')).toBe(await getColor('январь'));
    expect(await getColor('февраль')).not.toBe(await getColor('январь'));
  });

  test('expands and collapses all rows', async ({ page, seedData }) => {
    await createPlan(seedData);
    await openYearView(page);

    const expandAllButton = page.getByRole('button', {
      name: 'Раскрыть все',
    });
    await expect(getRow(page, 'Развлечения')).toBeVisible();
    await expect(getRow(page, 'Netflix')).toHaveCount(0);

    await expandAllButton.click();
    await expect(getRow(page, 'Netflix')).toBeVisible();

    await expandAllButton.click();
    await expect(page.locator('tbody tr')).toHaveText([
      /^Расходы/,
      /^В сбережения/,
      /^Доходы/,
    ]);
  });
});
