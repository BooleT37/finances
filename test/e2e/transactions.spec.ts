import type { Locator, Page } from '@playwright/test';
import dayjs from 'dayjs';
import 'dayjs/locale/ru.js';

import '../../src/lib/dayjs';
import { expect, test } from './fixtures';
import { testPrisma } from './db/client';
import { transactionNameCellClass } from '../../src/features/transactions/components/TransactionsTable/TransactionsTable.constants';
import { DATE_FORMAT } from '../../src/shared/constants';
import {
  TODAY_DAY,
  TODAY_MONTH,
  TODAY_YEAR,
} from '../../src/shared/utils/today';

// Matches the DatePickerInput default valueFormat under the ru DatesProvider locale.
const formatDateInput = (date: dayjs.Dayjs) =>
  date.locale('ru').format('MMMM D, YYYY');

async function selectTreeOption(
  page: Page,
  treeSelect: Locator,
  option: string,
) {
  await treeSelect.click();
  await treeSelect
    .locator('.rc-tree-select-selection-search-input')
    .fill(option);
  await page
    .locator('.treeSelectDropdown')
    .getByText(option, { exact: true })
    .first()
    .click();
}

async function selectOption(page: Page, label: string, option: string) {
  await page.getByRole('combobox', { name: label }).click();
  await page.getByRole('option', { name: option }).click();
}

interface VerifyTransactionOptions {
  /** Transaction comment. If omitted, row is located by categoryId alone. */
  name?: string;
  categoryId: number;
  subcategoryId?: number | null;
}

/**
 * Finds transaction row by (optionally) name, and grouping params
 * if there's no name, we just return the first found row inside the category/subcategory
 * It should be enough for 99% of test cases. If for whatever reason it's not enough,
 * tests should use other cells (like cost) to locate the row, and not use this function at all
 */
async function findTransactionRow(
  page: Page,
  { name, categoryId, subcategoryId }: VerifyTransactionOptions,
) {
  const subcategorySelector =
    subcategoryId != null
      ? `[data-testing-subcategory-id="${subcategoryId}"]`
      : '';
  const nameCell = page.locator(
    // There's no real way to find a row inside a specific group in mantine-react-table,
    // other than by setting data-attributes on the component side. It is a hack, but it works
    `.${transactionNameCellClass}[data-testing-category-id="${categoryId}"]${subcategorySelector}`,
    name ? { hasText: name } : undefined,
  );

  await expect(nameCell).toBeVisible();
  return nameCell.locator('xpath=ancestor::tr');
}

test.describe('Transaction creation', () => {
  test.beforeEach(async ({ page }) => {
    await page.goto('/transactions');
  });

  // One complex expense covers: negative cost, subcategory attribute, source, and
  // that actualDate ≠ date does not affect which month the row appears in.
  test('create an expense with subcategory, source, and a different actualDate', async ({
    page,
    seedData,
  }) => {
    const form = page.getByRole('form', { name: 'Форма транзакции' });

    await page.getByRole('button', { name: 'Добавить' }).click();
    await selectOption(page, 'Категория', 'Транспорт');
    await selectOption(page, 'Подкатегория', 'Такси');
    await page.getByLabel('Сумма (€)').fill('30');
    await selectOption(page, 'Источник', 'Vivid');

    // Set actualDate to previous month — row must still appear in the current month
    await page
      .getByRole('button', { name: 'Реальная дата отличается' })
      .click();
    await page.getByLabel('Реальная дата').click();
    await page.locator('button[data-direction="previous"]').click();
    await page
      .locator('button:not([data-direction]):not([data-outside])', {
        hasText: /^15$/,
      })
      .first()
      .click();

    await form.getByRole('button', { name: 'Добавить' }).click();

    const row = await findTransactionRow(page, {
      categoryId: seedData.categoryIds.транспорт,
      subcategoryId: seedData.subcategoryIds.такси,
    });
    await expect(row.getByText('-€30.00')).toBeVisible();
    await expect(row.getByText('Vivid')).toBeVisible();

    const created = await testPrisma.expense.findFirstOrThrow({
      where: {
        subcategoryId: seedData.subcategoryIds.такси,
        cost: 30,
      },
    });
    expect(created.createdById).toBe(seedData.userId);
    expect(created.updatedById).toBe(seedData.userId);

    await page.getByLabel('Сгруппировать по подкатегориям').click();
    await expect(
      page.locator(`.${transactionNameCellClass}[data-testing-depth="2"]`, {
        hasText: 'Такси',
      }),
    ).toBeVisible();
  });

  test('create an income transaction', async ({ page, seedData }) => {
    await page.getByRole('button', { name: 'Добавить' }).click();

    // Mantine SegmentedControl hides radio inputs behind labels; dispatchEvent bypasses hit-testing.
    await page
      .getByRole('radiogroup', { name: 'Тип' })
      .locator('input[value="income"]')
      .dispatchEvent('click');

    await selectOption(page, 'Категория', 'Зарплата');
    await page.getByLabel('Сумма (€)').fill('2000');

    await page
      .getByRole('form', { name: 'Форма транзакции' })
      .getByRole('button', { name: 'Добавить' })
      .click();

    const row = await findTransactionRow(page, {
      categoryId: seedData.categoryIds.зарплата,
    });
    // Income rows show a positive cost — no minus sign
    await expect(row.getByText('€2 000.00')).toBeVisible();
  });

  // Regression: after adding a transaction the sidebar used to reopen bound to
  // the just-created transaction (edit mode) instead of closing.
  test('sidebar closes after adding a transaction, instead of reopening in edit mode', async ({
    page,
    seedData,
  }) => {
    const form = page.getByRole('form', { name: 'Форма транзакции' });

    await page.getByRole('button', { name: 'Добавить' }).click();
    await expect(page.getByRole('heading', { name: 'Добавить' })).toBeVisible();

    await selectOption(page, 'Категория', 'Продукты');
    await page.getByLabel('Сумма (€)').fill('50');

    await form.getByRole('button', { name: 'Добавить' }).click();
    await page.waitForLoadState('networkidle');

    // Sidebar slides off-screen via CSS transform — toBeInViewport catches this,
    // toBeVisible would not.
    await expect(form).not.toBeInViewport();

    // The new transaction was still created and highlighted in the table.
    await findTransactionRow(page, {
      categoryId: seedData.categoryIds.продукты,
    });
  });

  test('create an expense with date in a previous month', async ({
    page,
    seedData,
  }) => {
    await page.getByRole('button', { name: 'Добавить' }).click();

    // Set the date to the previous month (day 15 — safe for all months).
    // Scoped to form because 'Дата' also appears in the table's sort/filter controls.
    await page
      .getByRole('form', { name: 'Форма транзакции' })
      .getByLabel('Дата')
      .click();
    await page.locator('button[data-direction="previous"]').click();
    await page
      .locator('button:not([data-direction]):not([data-outside])', {
        hasText: /^15$/,
      })
      .first()
      .click();

    await selectOption(page, 'Категория', 'Продукты');

    await page.getByLabel('Сумма (€)').fill('100');

    // Add a unique comment so this row is distinguishable from other продукты rows
    await page.getByLabel('Комментарий').fill('прошлый месяц');

    await page
      .getByRole('form', { name: 'Форма транзакции' })
      .getByRole('button', { name: 'Добавить' })
      .click();

    // Wait for the save request to complete before asserting absence
    await page.waitForLoadState('networkidle');

    // Transaction must NOT appear in the current month
    await expect(
      page.locator(
        `.${transactionNameCellClass}[data-testing-category-id="${seedData.categoryIds.продукты}"]`,
        { hasText: 'прошлый месяц' },
      ),
    ).toHaveCount(0);

    // Navigate to the previous month
    await page.getByRole('button', { name: 'Previous' }).click();
    await page.waitForLoadState('networkidle');

    // Now the row should be visible
    const row = await findTransactionRow(page, {
      categoryId: seedData.categoryIds.продукты,
      name: 'прошлый месяц',
    });
    await expect(row.getByText('-€100.00')).toBeVisible();
  });

  // Regression: the sidebar form is mounted permanently (it only slides off-screen),
  // so a new-transaction form used to keep the date of whichever month it was first
  // opened on. Reopening after switching months must re-seed the autofilled date.
  test('new-transaction date follows the selected month across reopen', async ({
    page,
  }) => {
    const form = page.getByRole('form', { name: 'Форма транзакции' });
    const dateField = form.getByLabel('Дата');

    const today = dayjs(`${TODAY_YEAR}-${TODAY_MONTH + 1}-${TODAY_DAY}`);
    const prevMonthStart = today.subtract(1, 'month').startOf('month');

    // Open on the previous month: date autofills to the 1st of that month.
    await page.getByRole('button', { name: 'Previous' }).click();
    await page.waitForLoadState('networkidle');
    await page.getByRole('button', { name: 'Добавить' }).click();
    await expect(dateField).toHaveText(formatDateInput(prevMonthStart));

    // Close, switch back to the current month, reopen.
    await page.getByRole('button', { name: 'Закрыть' }).click();
    await page.getByRole('button', { name: 'Next' }).click();
    await page.waitForLoadState('networkidle');
    await page.getByRole('button', { name: 'Добавить' }).click();

    // The current month autofills to today (not the stale previous-month date).
    await expect(dateField).toHaveText(formatDateInput(today));
  });
});

test.describe('Transaction components', () => {
  test('add two components in different categories; hint and rows appear', async ({
    page,
    seedData,
  }) => {
    await page.goto('/transactions');
    const form = page.getByRole('form', { name: 'Форма транзакции' });

    await page.getByRole('button', { name: 'Добавить' }).click();
    await selectOption(page, 'Категория', 'Продукты');
    await form.getByLabel('Сумма (€)').fill('100');
    await form.getByLabel('Комментарий').fill('Тест компонентов');

    // Open the components modal
    await form
      .getByRole('button', { name: 'Редактировать составляющие' })
      .click();
    const dialog = page.getByRole('dialog', { name: 'Составляющие' });

    // Add first component: 30 → Транспорт
    await dialog.getByRole('button', { name: 'Добавить составляющую' }).click();
    await dialog.getByPlaceholder('Сумма (€)').nth(0).fill('30');
    await selectTreeOption(
      page,
      dialog.locator('.treeSelect').nth(0),
      'Транспорт',
    );

    // Add second component: 20 → Развлечения
    await dialog.getByRole('button', { name: 'Добавить составляющую' }).click();
    await dialog.getByPlaceholder('Сумма (€)').nth(1).fill('20');
    await selectTreeOption(
      page,
      dialog.locator('.treeSelect').nth(1),
      'Развлечения',
    );

    // Modal shows correct remainder: 100 - 30 - 20 = 50
    await expect(dialog.getByText('Остаток: €50.00')).toBeVisible();
    await dialog.getByRole('button', { name: 'Сохранить' }).click();

    // Hint visible in the form with signed costs and remainder
    await expect(form.getByText('Из них:')).toBeVisible();
    await expect(form.getByText('-€30.00 из Транспорт')).toBeVisible();
    await expect(form.getByText('-€20.00 из Развлечения')).toBeVisible();
    await expect(form.getByText('(остаток: €50.00)')).toBeVisible();

    // Submit the transaction
    await form.getByRole('button', { name: 'Добавить' }).click();
    await page.waitForLoadState('networkidle');

    // Parent row: cost without components = 100 - 30 - 20 = 50 → -€50.00 main
    const parentRow = await findTransactionRow(page, {
      categoryId: seedData.categoryIds.продукты,
      name: 'Тест компонентов',
    });
    await expect(parentRow.getByText('-€50.00')).toBeVisible();
    await expect(parentRow.getByText('(-€100.00)')).toBeVisible();

    // Component rows appear under their respective categories
    await expect(
      page.locator(
        `.${transactionNameCellClass}[data-testing-category-id="${seedData.categoryIds.транспорт}"]`,
        { hasText: 'Тест компонентов' },
      ),
    ).toBeVisible();
    await expect(
      page.locator(
        `.${transactionNameCellClass}[data-testing-category-id="${seedData.categoryIds.развлечения}"]`,
        { hasText: 'Тест компонентов' },
      ),
    ).toBeVisible();
  });

  test('pre-existing transaction with components: verify hint, delete one component via modal', async ({
    page,
    seedData,
  }) => {
    await testPrisma.expense.create({
      data: {
        name: 'Покупка в магазине',
        cost: 100,
        date: new Date(TODAY_YEAR, TODAY_MONTH, TODAY_DAY),
        categoryId: seedData.categoryIds.продукты,
        projectId: seedData.projectId,
        components: {
          create: [
            {
              name: 'Аптека',
              cost: 30,
              categoryId: seedData.categoryIds.транспорт,
            },
            {
              name: 'Напитки',
              cost: 20,
              categoryId: seedData.categoryIds.развлечения,
            },
          ],
        },
      },
    });
    await page.goto('/transactions');

    // Component rows are visible in their categories
    await expect(
      page.locator(
        `.${transactionNameCellClass}[data-testing-category-id="${seedData.categoryIds.транспорт}"]`,
        { hasText: 'Аптека' },
      ),
    ).toBeVisible();
    await expect(
      page.locator(
        `.${transactionNameCellClass}[data-testing-category-id="${seedData.categoryIds.развлечения}"]`,
        { hasText: 'Напитки' },
      ),
    ).toBeVisible();

    // Open parent transaction
    const parentRow = await findTransactionRow(page, {
      categoryId: seedData.categoryIds.продукты,
      name: 'Покупка в магазине',
    });
    await parentRow.getByRole('button', { name: 'Редактировать' }).click();

    const form = page.getByRole('form', { name: 'Форма транзакции' });
    await expect(form.getByText('Из них:')).toBeVisible();

    // Open components modal — both rows should be pre-filled
    await form
      .getByRole('button', { name: 'Редактировать составляющие' })
      .click();
    const dialog = page.getByRole('dialog', { name: 'Составляющие' });
    await expect(dialog.getByPlaceholder('Сумма (€)')).toHaveCount(2);

    // Delete the first component (Аптека / Транспорт)
    await dialog.getByRole('button', { name: 'Удалить' }).first().click();
    await dialog.getByRole('button', { name: 'Сохранить' }).click();

    // Auto-save fires; wait for the table to update
    await expect(
      page.locator(
        `.${transactionNameCellClass}[data-testing-category-id="${seedData.categoryIds.транспорт}"]`,
        { hasText: 'Аптека' },
      ),
    ).toHaveCount(0);

    // Hint updates to single-component format
    await expect(
      form.getByText(/Из них -€20\.00 из «Развлечения»/),
    ).toBeVisible();
  });

  test('edit component via its own row action: modal opens, updated cost propagates', async ({
    page,
    seedData,
  }) => {
    await testPrisma.expense.create({
      data: {
        name: 'Семья',
        cost: 100,
        date: new Date(TODAY_YEAR, TODAY_MONTH, TODAY_DAY),
        categoryId: seedData.categoryIds.продукты,
        projectId: seedData.projectId,
        components: {
          create: [
            {
              name: 'Одежда',
              cost: 30,
              categoryId: seedData.categoryIds.транспорт,
            },
          ],
        },
      },
    });
    await page.goto('/transactions');

    // Click "Редактировать" on the component row — opens sidebar + modal together
    const componentRow = await findTransactionRow(page, {
      categoryId: seedData.categoryIds.транспорт,
      name: 'Одежда',
    });
    await componentRow.getByRole('button', { name: 'Редактировать' }).click();

    const dialog = page.getByRole('dialog', { name: 'Составляющие' });
    await expect(dialog).toBeVisible();

    // Change the component cost from 30 to 50
    await dialog.getByPlaceholder('Сумма (€)').fill('-50');
    await dialog.getByRole('button', { name: 'Сохранить' }).click();

    // Auto-save fires; component row updates to new cost
    const updatedComponentRow = await findTransactionRow(page, {
      categoryId: seedData.categoryIds.транспорт,
      name: 'Одежда',
    });
    await expect(updatedComponentRow.getByText('-€50.00')).toBeVisible();

    // Parent row remainder updates: 100 - 50 = 50
    const parentRow = await findTransactionRow(page, {
      categoryId: seedData.categoryIds.продукты,
      name: 'Семья',
    });
    await expect(parentRow.getByText('-€50.00')).toBeVisible();
  });
});

test.describe('Transaction editing', () => {
  test('change type income→expense flips cost sign in table via auto-save', async ({
    page,
    seedData,
  }) => {
    await testPrisma.expense.create({
      data: {
        name: 'Смена типа',
        cost: 50, // positive income cost
        date: new Date(TODAY_YEAR, TODAY_MONTH, TODAY_DAY),
        categoryId: seedData.categoryIds.зарплата,
        projectId: seedData.projectId,
      },
    });
    await page.goto('/transactions');

    const incomeRow = await findTransactionRow(page, {
      categoryId: seedData.categoryIds.зарплата,
      name: 'Смена типа',
    });
    await expect(incomeRow.getByText('€50.00')).toBeVisible();

    await incomeRow.getByRole('button', { name: 'Редактировать' }).click();

    // Switch to expense type
    await page
      .getByRole('radiogroup', { name: 'Тип' })
      .locator('input[value="expense"]')
      .dispatchEvent('click');
    await selectOption(page, 'Категория', 'Продукты');

    // Auto-save fires and the row moves to the expense section with a negative cost
    const expenseRow = await findTransactionRow(page, {
      categoryId: seedData.categoryIds.продукты,
      name: 'Смена типа',
    });
    await expect(expenseRow.getByText('-€50.00')).toBeVisible();
  });

  test('close sidebar with validation error shows confirm; dismiss keeps changes; confirm discards', async ({
    page,
    seedData,
  }) => {
    await testPrisma.expense.create({
      data: {
        name: 'Несохранённые изменения',
        cost: -50,
        date: new Date(TODAY_YEAR, TODAY_MONTH, TODAY_DAY),
        categoryId: seedData.categoryIds.продукты,
        projectId: seedData.projectId,
      },
    });
    await page.goto('/transactions');

    const row = await findTransactionRow(page, {
      categoryId: seedData.categoryIds.продукты,
      name: 'Несохранённые изменения',
    });
    await row.getByRole('button', { name: 'Редактировать' }).click();

    const form = page.getByRole('form', { name: 'Форма транзакции' });

    // Clear the cost to introduce a validation error — auto-save is skipped on
    // invalid forms, so the "unsaved changes" confirm dialog is the only guard.
    await form.getByLabel('Сумма (€)').fill('');

    // Close → confirm dialog should appear
    await page.getByRole('button', { name: 'Закрыть' }).click();
    await expect(page.getByRole('dialog')).toBeVisible();

    // Dismiss → sidebar stays open, change is preserved
    await page
      .getByRole('dialog')
      .getByRole('button', { name: 'Продолжить редактирование' })
      .click();
    await expect(form).toBeVisible();
    await expect(form.getByLabel('Сумма (€)')).toHaveValue('');

    // Close again → confirm dialog
    await page.getByRole('button', { name: 'Закрыть' }).click();

    // Confirm → sidebar closes, change is discarded
    await page
      .getByRole('dialog')
      .getByRole('button', { name: 'Отменить' })
      .click();
    // Sidebar slides off-screen via CSS transform (translateX 100%) — use
    // toBeInViewport rather than toBeVisible, which CSS transforms don't affect.
    await expect(form).not.toBeInViewport();

    // Table still shows the original cost (discarded change)
    await expect(row.getByText('-€50.00')).toBeVisible();
  });

  test('edit cost with auto-save, then delete via row action', async ({
    page,
    seedData,
  }) => {
    const tx = await testPrisma.expense.create({
      data: {
        name: 'Правка и удаление',
        cost: -50,
        date: new Date(TODAY_YEAR, TODAY_MONTH, TODAY_DAY),
        categoryId: seedData.categoryIds.продукты,
        sourceId: seedData.sourceIds.вивид,
        projectId: seedData.projectId,
      },
    });
    await page.goto('/transactions');

    const row = await findTransactionRow(page, {
      categoryId: seedData.categoryIds.продукты,
      name: 'Правка и удаление',
    });

    await row.getByRole('button', { name: 'Редактировать' }).click();

    const form = page.getByRole('form', { name: 'Форма транзакции' });

    // Verify pre-filled fields match what was saved
    await expect(form.getByLabel('Сумма (€)')).toHaveValue('-50');
    await expect(
      form.getByRole('combobox', { name: 'Категория', exact: true }),
    ).toHaveValue('Продукты');
    await expect(form.getByRole('combobox', { name: 'Источник' })).toHaveValue(
      'Vivid',
    );
    await expect(form.getByLabel('Комментарий')).toHaveValue(
      'Правка и удаление',
    );

    await form.getByLabel('Сумма (€)').fill('75');
    await expect(row.getByText('-€75.00')).toBeVisible();

    await page.getByRole('button', { name: 'Закрыть' }).click();
    await page.waitForLoadState('networkidle');

    const edited = await testPrisma.expense.findUniqueOrThrow({
      where: { id: tx.id },
    });
    expect(edited.updatedById).toBe(seedData.userId);
    expect(edited.createdById).toBeNull();

    await row.getByRole('button', { name: 'Удалить' }).click();
    await page
      .getByRole('dialog')
      .getByRole('button', { name: 'Удалить' })
      .click();
    await page.waitForLoadState('networkidle');

    await expect(
      page.locator(
        `.${transactionNameCellClass}[data-testing-category-id="${seedData.categoryIds.продукты}"]`,
        { hasText: 'Правка и удаление' },
      ),
    ).toHaveCount(0);
  });
});

test.describe('Transaction search', () => {
  test('search box matches transactions by cost, ignoring sign', async ({
    page,
    seedData,
  }) => {
    await testPrisma.expense.create({
      data: {
        name: 'Кофе',
        cost: -75.5,
        date: new Date(TODAY_YEAR, TODAY_MONTH, TODAY_DAY),
        categoryId: seedData.categoryIds.продукты,
        projectId: seedData.projectId,
      },
    });
    await testPrisma.expense.create({
      data: {
        name: 'Возврат налога',
        cost: 75.5,
        date: new Date(TODAY_YEAR, TODAY_MONTH, TODAY_DAY),
        categoryId: seedData.categoryIds.зарплата,
        projectId: seedData.projectId,
      },
    });
    await testPrisma.expense.create({
      data: {
        name: 'Не должно найтись',
        cost: -20,
        date: new Date(TODAY_YEAR, TODAY_MONTH, TODAY_DAY),
        categoryId: seedData.categoryIds.продукты,
        projectId: seedData.projectId,
      },
    });

    await page.goto('/transactions');

    const searchInput = page.getByPlaceholder('Найти...');

    // Query without a leading "-" matches both the expense (-75.5) and the
    // income (75.5) transaction — matching is sign-insensitive.
    await searchInput.fill('75.5');
    await expect(
      page.locator(`.${transactionNameCellClass}`, { hasText: 'Кофе' }),
    ).toBeVisible();
    await expect(
      page.locator(`.${transactionNameCellClass}`, {
        hasText: 'Возврат налога',
      }),
    ).toBeVisible();
    await expect(
      page.locator(`.${transactionNameCellClass}`, {
        hasText: 'Не должно найтись',
      }),
    ).toHaveCount(0);

    // Same result with a leading "-" in the query.
    await searchInput.fill('-75.5');
    await expect(
      page.locator(`.${transactionNameCellClass}`, { hasText: 'Кофе' }),
    ).toBeVisible();
    await expect(
      page.locator(`.${transactionNameCellClass}`, {
        hasText: 'Возврат налога',
      }),
    ).toBeVisible();
  });

  test('search box matches a split transaction by its total cost, and matches an individual component by its own cost', async ({
    page,
    seedData,
  }) => {
    await testPrisma.expense.create({
      data: {
        name: 'Сплит покупка',
        cost: 100,
        date: new Date(TODAY_YEAR, TODAY_MONTH, TODAY_DAY),
        categoryId: seedData.categoryIds.продукты,
        projectId: seedData.projectId,
        components: {
          create: [
            {
              name: 'Такси',
              cost: 30,
              categoryId: seedData.categoryIds.транспорт,
            },
          ],
        },
      },
    });

    await page.goto('/transactions');

    const searchInput = page.getByPlaceholder('Найти...');
    const parentRow = () =>
      page.locator(
        `.${transactionNameCellClass}[data-testing-category-id="${seedData.categoryIds.продукты}"]`,
        { hasText: 'Сплит покупка' },
      );
    const componentRow = () =>
      page.locator(
        `.${transactionNameCellClass}[data-testing-category-id="${seedData.categoryIds.транспорт}"]`,
        { hasText: 'Такси' },
      );

    // The parent row displays only the remainder (100 - 30 = 70), but the
    // transaction's true total cost (100) should still be searchable.
    await searchInput.fill('100');
    await expect(parentRow()).toBeVisible();
    await expect(componentRow()).toBeVisible();

    // Neither the remainder (70) nor the total (100) matches "30" — but the
    // component's own cost does, so it surfaces on its own without its parent.
    await searchInput.fill('30');
    await expect(componentRow()).toBeVisible();
    await expect(parentRow()).toHaveCount(0);
  });
});

test.describe('Inline cell editing', () => {
  test('editing cost, name, date, and source inline updates the table and syncs the open sidebar form', async ({
    page,
    seedData,
  }) => {
    await testPrisma.expense.create({
      data: {
        name: 'Инлайн правка',
        cost: -40,
        // Prisma serializes a Date for a `@db.Date` column via its UTC
        // getters, so a plain `new Date(y, m, d)` (local time) can land on
        // the wrong calendar day depending on the test runner's timezone.
        // Date.UTC pins it to the exact intended day regardless of TZ.
        date: new Date(Date.UTC(TODAY_YEAR, TODAY_MONTH, TODAY_DAY)),
        categoryId: seedData.categoryIds.продукты,
        projectId: seedData.projectId,
      },
    });
    await page.goto('/transactions');

    const row = await findTransactionRow(page, {
      categoryId: seedData.categoryIds.продукты,
      name: 'Инлайн правка',
    });

    // Open the sidebar on this same transaction so we can verify inline edits
    // keep it in sync, not just the table.
    await row.getByRole('button', { name: 'Редактировать' }).click();
    const form = page.getByRole('form', { name: 'Форма транзакции' });

    // --- Cost ---
    await row.getByText('-€40.00').click();
    await page.getByRole('textbox', { name: 'Сумма', exact: true }).fill('65');
    await page.keyboard.press('Enter');
    await expect(row.getByText('-€65.00')).toBeVisible();
    await expect(form.getByLabel('Сумма (€)')).toHaveValue('-65');

    // --- Name ---
    await page
      .locator(`.${transactionNameCellClass}`, { hasText: 'Инлайн правка' })
      .click();
    await page.getByRole('textbox', { name: 'Имя' }).fill('Инлайн правка 2');
    await page.keyboard.press('Enter');
    await expect(
      page.locator(`.${transactionNameCellClass}`, {
        hasText: 'Инлайн правка 2',
      }),
    ).toBeVisible();
    await expect(form.getByLabel('Комментарий')).toHaveValue('Инлайн правка 2');

    // --- Date ---
    // TODAY_DAY is frozen at 15 in test mode (see today.ts) — 10 is a safe,
    // distinct target day within the same month.
    const today = dayjs(`${TODAY_YEAR}-${TODAY_MONTH + 1}-${TODAY_DAY}`);
    const targetDay = 10;
    const targetDate = today.date(targetDay);
    await row.getByText(today.format(DATE_FORMAT)).click();
    await page
      .locator('button:not([data-direction]):not([data-outside])', {
        hasText: new RegExp(`^${targetDay}$`),
      })
      .first()
      .click();
    await expect(row.getByText(targetDate.format(DATE_FORMAT))).toBeVisible();
    await expect(form.getByLabel('Дата')).toHaveText(
      formatDateInput(targetDate),
    );

    // --- Source ---
    // The cell starts empty (no source set), so it can't be targeted by text.
    // Scoped to `row` — the sidebar's own Источник field is also on screen.
    await row.locator('td').nth(3).click();
    await row.getByRole('combobox', { name: 'Источник' }).click();
    await page.getByRole('option', { name: 'Vivid' }).click();
    await expect(row.getByText('Vivid')).toBeVisible();
    await expect(form.getByRole('combobox', { name: 'Источник' })).toHaveValue(
      'Vivid',
    );
  });

  test('inline editing an invalid cost value is not saved', async ({
    page,
    seedData,
  }) => {
    await testPrisma.expense.create({
      data: {
        name: 'Проверка валидации',
        cost: -40,
        date: new Date(TODAY_YEAR, TODAY_MONTH, TODAY_DAY),
        categoryId: seedData.categoryIds.продукты,
        projectId: seedData.projectId,
      },
    });
    await page.goto('/transactions');

    const row = await findTransactionRow(page, {
      categoryId: seedData.categoryIds.продукты,
      name: 'Проверка валидации',
    });

    await row.getByText('-€40.00').click();
    const input = page.getByRole('textbox', { name: 'Сумма', exact: true });
    await input.fill('not-a-number');
    await expect(input).toHaveAttribute('aria-invalid', 'true');

    // Escape discards the invalid draft instead of saving it.
    await page.keyboard.press('Escape');
    await expect(row.getByText('-€40.00')).toBeVisible();
  });

  test('components branch: inline editing a component cost updates the parent remainder; editing its name only changes its own display', async ({
    page,
    seedData,
  }) => {
    await testPrisma.expense.create({
      data: {
        name: 'Родитель',
        cost: 100,
        date: new Date(TODAY_YEAR, TODAY_MONTH, TODAY_DAY),
        categoryId: seedData.categoryIds.продукты,
        projectId: seedData.projectId,
        components: {
          create: [
            {
              name: 'Составляющая',
              cost: 30,
              categoryId: seedData.categoryIds.транспорт,
            },
          ],
        },
      },
    });
    await page.goto('/transactions');

    const parentRow = await findTransactionRow(page, {
      categoryId: seedData.categoryIds.продукты,
      name: 'Родитель',
    });
    // Parent's own remainder: 100 - 30 = 70
    await expect(parentRow.getByText('-€70.00')).toBeVisible();

    const componentRow = await findTransactionRow(page, {
      categoryId: seedData.categoryIds.транспорт,
      name: 'Составляющая',
    });

    // --- Inline-edit the component's cost: 30 → 50 ---
    await componentRow.getByText('-€30.00').click();
    await page.getByRole('textbox', { name: 'Сумма', exact: true }).fill('50');
    await page.keyboard.press('Enter');
    await expect(componentRow.getByText('-€50.00')).toBeVisible();

    // Parent remainder recalculates: 100 - 50 = 50
    const updatedParentRow = await findTransactionRow(page, {
      categoryId: seedData.categoryIds.продукты,
      name: 'Родитель',
    });
    await expect(updatedParentRow.getByText('-€50.00')).toBeVisible();
    await expect(updatedParentRow.getByText('(-€100.00)')).toBeVisible();

    // --- Inline-edit the component's name: only its own display changes ---
    await page
      .locator(`.${transactionNameCellClass}`, { hasText: 'Составляющая' })
      .click();
    await page.getByRole('textbox', { name: 'Имя' }).fill('Новое имя');
    await page.keyboard.press('Enter');
    await expect(
      page.locator(`.${transactionNameCellClass}`, {
        hasText: 'Новое имя (составляющая',
      }),
    ).toBeVisible();

    // Parent's own name is untouched. Exact match — the component's new
    // composite display ("Новое имя (составляющая "Родитель")") also
    // contains "Родитель" as a substring.
    await expect(
      page.locator(`.${transactionNameCellClass}`, {
        hasText: /^Родитель$/,
      }),
    ).toBeVisible();
  });
});

test.describe('Subscriptions', () => {
  test('create transaction: select subscription auto-fills name, cost, source', async ({
    page,
    seedData,
  }) => {
    await testPrisma.subscription.create({
      data: {
        name: 'Спотифай',
        cost: 9.99,
        categoryId: seedData.categoryIds.развлечения,
        sourceId: seedData.sourceIds.вивид,
        period: 1,
        firstDate: new Date(TODAY_YEAR, TODAY_MONTH, 1),
        active: true,
        projectId: seedData.projectId,
      },
    });
    await page.goto('/transactions');

    const form = page.getByRole('form', { name: 'Форма транзакции' });

    await page.getByRole('button', { name: 'Добавить' }).click();
    await selectOption(page, 'Категория', 'Развлечения');

    // Subscription field appears for this category
    await expect(
      form.getByRole('combobox', { name: 'Подписка' }),
    ).toBeVisible();
    await selectOption(page, 'Подписка', 'Спотифай');

    // Form auto-fills name, cost and source from the subscription
    await expect(form.getByLabel('Комментарий')).toHaveValue('Спотифай');
    await expect(form.getByLabel('Сумма (€)')).toHaveValue('-9.99');
    await expect(form.getByRole('combobox', { name: 'Источник' })).toHaveValue(
      'Vivid',
    );

    await form.getByRole('button', { name: 'Добавить' }).click();
    await page.waitForLoadState('networkidle');

    const row = await findTransactionRow(page, {
      name: 'Спотифай',
      categoryId: seedData.categoryIds.развлечения,
    });
    await expect(row.getByRole('img', { name: 'Подписка' })).toBeVisible();
  });

  test('create transaction: subscription autofill skips pre-filled fields', async ({
    page,
    seedData,
  }) => {
    await testPrisma.subscription.create({
      data: {
        name: 'Спотифай',
        cost: 9.99,
        categoryId: seedData.categoryIds.развлечения,
        sourceId: seedData.sourceIds.вивид,
        period: 1,
        firstDate: new Date(TODAY_YEAR, TODAY_MONTH, 1),
        active: true,
        projectId: seedData.projectId,
      },
    });
    await page.goto('/transactions');

    const form = page.getByRole('form', { name: 'Форма транзакции' });

    await page.getByRole('button', { name: 'Добавить' }).click();
    await selectOption(page, 'Категория', 'Развлечения');

    // Type a custom name before selecting a subscription
    await form.getByLabel('Комментарий').fill('Мой платёж');

    await selectOption(page, 'Подписка', 'Спотифай');

    // Pre-filled name is preserved — subscription autofill skips non-empty fields
    await expect(form.getByLabel('Комментарий')).toHaveValue('Мой платёж');
    // Empty cost and source are filled from the subscription
    await expect(form.getByLabel('Сумма (€)')).toHaveValue('-9.99');
    await expect(form.getByRole('combobox', { name: 'Источник' })).toHaveValue(
      'Vivid',
    );
  });

  test('edit subscription transaction: change subscription auto-saves, preserves existing fields', async ({
    page,
    seedData,
  }) => {
    const firstDate = new Date(TODAY_YEAR, TODAY_MONTH, 1);
    const sub1 = await testPrisma.subscription.create({
      data: {
        name: 'Спотифай',
        cost: 9.99,
        categoryId: seedData.categoryIds.развлечения,
        sourceId: seedData.sourceIds.вивид,
        period: 1,
        firstDate,
        active: true,
        projectId: seedData.projectId,
      },
    });
    await testPrisma.subscription.create({
      data: {
        name: 'Кинопоиск',
        cost: 5.99,
        categoryId: seedData.categoryIds.развлечения,
        sourceId: seedData.sourceIds.вивид,
        period: 1,
        firstDate,
        active: true,
        projectId: seedData.projectId,
      },
    });
    await testPrisma.expense.create({
      data: {
        name: 'Спотифай',
        cost: -9.99,
        date: new Date(TODAY_YEAR, TODAY_MONTH, TODAY_DAY),
        categoryId: seedData.categoryIds.развлечения,
        sourceId: seedData.sourceIds.вивид,
        subscriptionId: sub1.id,
        projectId: seedData.projectId,
      },
    });
    await page.goto('/transactions');

    const row = await findTransactionRow(page, {
      name: 'Спотифай',
      categoryId: seedData.categoryIds.развлечения,
    });
    await row.getByRole('button', { name: 'Редактировать' }).click();

    const form = page.getByRole('form', { name: 'Форма транзакции' });

    // Subscription field shows the original subscription
    await expect(form.getByRole('combobox', { name: 'Подписка' })).toHaveValue(
      'Спотифай',
    );

    // Change subscription — existing name and cost are preserved (fields were non-empty)
    await selectOption(page, 'Подписка', 'Кинопоиск');
    await expect(form.getByLabel('Комментарий')).toHaveValue('Спотифай');
    await expect(form.getByLabel('Сумма (€)')).toHaveValue('-9.99');

    // Auto-save fires after the debounce; row is found by the unchanged name
    const updatedRow = await findTransactionRow(page, {
      name: 'Спотифай',
      categoryId: seedData.categoryIds.развлечения,
    });
    await expect(updatedRow.getByText('-€9.99')).toBeVisible();
  });

  test('edit transaction: link a yearly subscription due next month, which then counts as paid', async ({
    page,
    seedData,
  }) => {
    const insurance = await testPrisma.subscription.create({
      data: {
        name: 'Страховка',
        cost: 168.5,
        categoryId: seedData.categoryIds.развлечения,
        period: 12,
        firstDate: new Date(Date.UTC(TODAY_YEAR - 1, TODAY_MONTH + 1, 2)),
        active: true,
        projectId: seedData.projectId,
      },
    });
    const payment = await testPrisma.expense.create({
      data: {
        name: 'Списание',
        cost: 168.5,
        date: new Date(TODAY_YEAR, TODAY_MONTH, TODAY_DAY),
        categoryId: seedData.categoryIds.развлечения,
        projectId: seedData.projectId,
      },
    });
    await page.goto('/transactions');

    const row = await findTransactionRow(page, {
      name: 'Списание',
      categoryId: seedData.categoryIds.развлечения,
    });
    await row.getByRole('button', { name: 'Редактировать' }).click();
    await selectOption(page, 'Подписка', 'Страховка');
    await expect
      .poll(async () => {
        const { subscriptionId } = await testPrisma.expense.findUniqueOrThrow({
          where: { id: payment.id },
        });
        return subscriptionId;
      })
      .toBe(insurance.id);

    await page.reload();
    await page.getByRole('button', { name: 'Next' }).click();
    await page.getByText(/^Ещё/).hover();
    const upcomingSubscriptions = page.getByLabel(/^Ещё/);
    await expect(upcomingSubscriptions.getByText('Netflix')).toBeVisible();
    await expect(upcomingSubscriptions.getByText('Страховка')).toHaveCount(0);
  });

  test('toggle upcoming subscriptions: rows appear/disappear, no actions, excluded from total', async ({
    page,
    seedData,
  }) => {
    const firstDate = new Date(TODAY_YEAR, TODAY_MONTH, 1);
    await testPrisma.expense.create({
      data: {
        name: 'Обед',
        cost: -50,
        date: new Date(TODAY_YEAR, TODAY_MONTH, TODAY_DAY),
        categoryId: seedData.categoryIds.развлечения,
        projectId: seedData.projectId,
      },
    });
    await testPrisma.subscription.create({
      data: {
        name: 'Спотифай',
        cost: 9.99,
        categoryId: seedData.categoryIds.развлечения,
        sourceId: seedData.sourceIds.вивид,
        period: 1,
        firstDate,
        active: true,
        projectId: seedData.projectId,
      },
    });
    await page.goto('/transactions');

    // Toggle is off by default — upcoming subscription row is not shown
    await expect(
      page.locator(
        `.${transactionNameCellClass}[data-testing-category-id="${seedData.categoryIds.развлечения}"]`,
        { hasText: 'Спотифай' },
      ),
    ).toHaveCount(0);

    // Развлечения aggregate shows only the regular transaction.
    // Use data-testing-depth="1" to target the category-level aggregate row specifically
    // (individual transaction rows also have 'Развлечения' in their cells, causing ambiguity
    // with a plain text filter).
    const развлеченияAggRow = page
      .locator(`.${transactionNameCellClass}[data-testing-depth="1"]`, {
        hasText: 'Развлечения',
      })
      .locator('xpath=ancestor::tr');
    await expect(развлеченияAggRow.getByText('-€50.00').first()).toBeVisible();

    // Enable upcoming subscriptions — hover the badge to open the dropdown, then click the toggle
    await page.getByText(/^Ещё/).hover();
    await page.getByRole('button', { name: 'Показать в таблице' }).click();

    const upcomingRow = await findTransactionRow(page, {
      name: 'Спотифай',
      categoryId: seedData.categoryIds.развлечения,
    });

    // Upcoming row shows the subscription badge
    await expect(
      upcomingRow.getByRole('img', { name: 'Предстоящая подписка' }),
    ).toBeVisible();

    // Upcoming rows have no edit or delete actions
    await expect(
      upcomingRow.getByRole('button', { name: 'Редактировать' }),
    ).toHaveCount(0);
    await expect(
      upcomingRow.getByRole('button', { name: 'Удалить' }),
    ).toHaveCount(0);

    // Aggregate total is unchanged — upcoming subscriptions are excluded
    await expect(развлеченияAggRow.getByText('-€50.00').first()).toBeVisible();

    // Disable upcoming subscriptions — row disappears
    await page.getByText(/^Ещё/).hover();
    await page.getByRole('button', { name: 'Скрыть в таблице' }).click();
    await expect(
      page.locator(
        `.${transactionNameCellClass}[data-testing-category-id="${seedData.categoryIds.развлечения}"]`,
        { hasText: 'Спотифай' },
      ),
    ).toHaveCount(0);
  });

  test('create subscription from transaction: modal opens pre-filled, creates subscription and links it', async ({
    page,
    seedData,
  }) => {
    await page.goto('/transactions');

    const form = page.getByRole('form', { name: 'Форма транзакции' });
    await page.getByRole('button', { name: 'Добавить' }).click();

    // Fill in some fields before opening the modal
    await selectOption(page, 'Категория', 'Развлечения');
    await form.getByLabel('Комментарий').fill('Спотифай');
    await form.getByLabel('Сумма (€)').fill('9.99');

    // "Create subscription" button is visible (no subscription selected yet)
    const createSubBtn = form.getByRole('button', {
      name: 'Создать подписку',
    });
    await expect(createSubBtn).toBeVisible();
    await createSubBtn.click();

    // Modal opens with fields pre-filled from the transaction form
    const modal = page.getByRole('dialog', { name: 'Создать подписку' });
    await expect(modal).toBeVisible();
    await expect(modal.getByLabel('Название')).toHaveValue('Спотифай');
    await expect(modal.getByLabel('Цена')).toHaveValue('9.99');

    // Pick today's date for "first date" via the calendar
    await modal.getByLabel('Дата начала').click();
    await page
      .locator('button:not([data-direction]):not([data-outside])', {
        hasText: new RegExp(`^${TODAY_DAY}$`),
      })
      .first()
      .click();

    await modal.getByRole('button', { name: 'Добавить' }).click();
    await page.waitForLoadState('networkidle');

    // Modal closes
    await expect(modal).not.toBeVisible();

    // Subscription field is now filled in the transaction form
    await expect(form.getByRole('combobox', { name: 'Подписка' })).toHaveValue(
      'Спотифай',
    );

    // "Create subscription" button is hidden once a subscription is linked
    await expect(createSubBtn).not.toBeVisible();

    // Verify the subscription was actually created in the DB
    const created = await testPrisma.subscription.findFirst({
      where: { name: 'Спотифай', projectId: seedData.projectId },
    });
    expect(created).not.toBeNull();
    expect(created?.categoryId).toBe(seedData.categoryIds.развлечения);
  });

  test('create subscription from transaction: category validation error shown only once', async ({
    page,
  }) => {
    await page.goto('/transactions');

    const form = page.getByRole('form', { name: 'Форма транзакции' });
    await page.getByRole('button', { name: 'Добавить' }).click();

    // Open create subscription modal without filling any fields
    await form.getByRole('button', { name: 'Создать подписку' }).click();

    const modal = page.getByRole('dialog', { name: 'Создать подписку' });
    await expect(modal).toBeVisible();

    // Submit without filling required fields to trigger validation
    await modal.getByRole('button', { name: 'Добавить' }).click();

    // Category validation message appears exactly once (not duplicated)
    const categoryErrors = modal.getByText('Категория обязательна');
    await expect(categoryErrors).toHaveCount(1);
  });

  test('create subscription from transaction: fields applied back to sidebar on success', async ({
    page,
    seedData,
  }) => {
    await page.goto('/transactions');

    const form = page.getByRole('form', { name: 'Форма транзакции' });
    await page.getByRole('button', { name: 'Добавить' }).click();

    // Open modal without pre-filling category or source in the sidebar
    await form.getByRole('button', { name: 'Создать подписку' }).click();

    const modal = page.getByRole('dialog', { name: 'Создать подписку' });
    await expect(modal).toBeVisible();

    // Fill all required fields in the modal, including category and source
    await modal.getByLabel('Название').fill('Яндекс Музыка');
    await modal.getByLabel('Цена').fill('169');

    await selectTreeOption(
      page,
      modal.locator('.treeSelect').first(),
      'Продукты',
    );

    await modal.getByLabel('Дата начала').click();
    await page
      .locator('button:not([data-direction]):not([data-outside])', {
        hasText: new RegExp(`^${TODAY_DAY}$`),
      })
      .first()
      .click();

    await modal.getByRole('combobox', { name: 'Источник' }).click();
    await page.getByRole('option', { name: 'Vivid' }).click();

    await modal.getByRole('button', { name: 'Добавить' }).click();
    await page.waitForLoadState('networkidle');

    await expect(modal).not.toBeVisible();

    // Category and source from the modal are applied back to the sidebar form
    await expect(
      form.getByRole('combobox', { name: 'Категория', exact: true }),
    ).toHaveValue('Продукты');
    await expect(form.getByRole('combobox', { name: 'Источник' })).toHaveValue(
      'Vivid',
    );
    // Comment/name is applied back too
    await expect(form.getByLabel('Комментарий')).toHaveValue('Яндекс Музыка');

    // Clean up
    await testPrisma.subscription.deleteMany({
      where: { name: 'Яндекс Музыка', projectId: seedData.projectId },
    });
  });

  test('create transaction from upcoming subscription: transaction created with correct data and sidebar opens', async ({
    page,
    seedData,
  }) => {
    // Seed an upcoming subscription due this month
    const firstDate = dayjs(
      `${TODAY_YEAR}-${String(TODAY_MONTH + 1).padStart(2, '0')}-05`,
    );
    await testPrisma.subscription.create({
      data: {
        name: 'Спотифай',
        cost: 9.99,
        categoryId: seedData.categoryIds.развлечения,
        sourceId: seedData.sourceIds.вивид,
        period: 1,
        firstDate: new Date(Date.UTC(TODAY_YEAR, TODAY_MONTH, 5)),
        active: true,
        projectId: seedData.projectId,
      },
    });
    await page.goto('/transactions');

    // Enable upcoming subscriptions
    await page.getByText(/^Ещё/).hover();
    await page.getByRole('button', { name: 'Показать в таблице' }).click();

    const upcomingRow = await findTransactionRow(page, {
      name: 'Спотифай',
      categoryId: seedData.categoryIds.развлечения,
    });

    // Click "Создать транзакцию" button
    await upcomingRow
      .getByRole('button', { name: 'Создать транзакцию' })
      .click();
    await page.waitForLoadState('networkidle');

    // Sidebar opens with the newly created transaction
    const form = page.getByRole('form', { name: 'Форма транзакции' });
    await expect(form).toBeVisible();

    // Name is filled from subscription
    await expect(form.getByLabel('Комментарий')).toHaveValue('Спотифай');

    // Cost is filled from subscription (expense, so positive magnitude in the field)
    await expect(form.getByLabel('Сумма (€)')).toHaveValue('-9.99');

    // Date is filled from subscription's firstDate
    const dateInput = form.getByLabel('Дата');
    await expect(dateInput).toHaveText(formatDateInput(firstDate));

    // Row disappears from upcoming section (transaction now exists)
    await expect(
      page.locator(
        `.${transactionNameCellClass}[data-testing-category-id="${seedData.categoryIds.развлечения}"]`,
        { hasText: 'Спотифай' },
      ),
    ).toHaveCount(1);
    // The row that remains is the real transaction (no upcoming badge)
    const txRow = await findTransactionRow(page, {
      name: 'Спотифай',
      categoryId: seedData.categoryIds.развлечения,
    });
    await expect(
      txRow.getByRole('img', { name: 'Предстоящая подписка' }),
    ).toHaveCount(0);
  });

  test('create transaction from subscription: unsaved changes warning prevents transaction creation when user cancels', async ({
    page,
    seedData,
  }) => {
    const firstDate = new Date(TODAY_YEAR, TODAY_MONTH, 5);
    await testPrisma.subscription.create({
      data: {
        name: 'Спотифай',
        cost: 9.99,
        categoryId: seedData.categoryIds.развлечения,
        sourceId: seedData.sourceIds.вивид,
        period: 1,
        firstDate,
        active: true,
        projectId: seedData.projectId,
      },
    });
    await page.goto('/transactions');

    // Open sidebar and make it dirty by typing in the name field
    await page.getByRole('button', { name: 'Добавить' }).click();
    const form = page.getByRole('form', { name: 'Форма транзакции' });
    await form.getByLabel('Комментарий').fill('Черновик');

    // Enable upcoming subscriptions
    await page.getByText(/^Ещё/).hover();
    await page.getByRole('button', { name: 'Показать в таблице' }).click();

    const upcomingRow = await findTransactionRow(page, {
      name: 'Спотифай',
      categoryId: seedData.categoryIds.развлечения,
    });

    // Click "Создать транзакцию" — the unsaved-changes dialog should appear.
    // The open sidebar overlays the table, so we dispatch directly to bypass
    // the pointer-events interception (same pattern as Mantine SegmentedControl).
    await upcomingRow
      .getByRole('button', { name: 'Создать транзакцию' })
      .dispatchEvent('click');

    await expect(
      page.getByRole('heading', { name: 'Несохранённые изменения' }),
    ).toBeVisible();

    // Choose "Продолжить редактирование" — transaction must NOT be created
    await page
      .getByRole('button', { name: 'Продолжить редактирование' })
      .click();
    await page.waitForLoadState('networkidle');

    // Sidebar still shows the draft (unsaved changes preserved)
    await expect(form.getByLabel('Комментарий')).toHaveValue('Черновик');

    // Upcoming row is still in the table (no transaction was created)
    await expect(
      upcomingRow.getByRole('img', { name: 'Предстоящая подписка' }),
    ).toBeVisible();

    // Confirm no transaction was created in the DB
    const created = await testPrisma.expense.findFirst({
      where: { name: 'Спотифай', projectId: seedData.projectId },
    });
    expect(created).toBeNull();
  });

  test('create transaction from subscription: unsaved changes confirmation appears only once when user confirms', async ({
    page,
    seedData,
  }) => {
    const firstDate = new Date(Date.UTC(TODAY_YEAR, TODAY_MONTH, 5));
    await testPrisma.subscription.create({
      data: {
        name: 'Спотифай',
        cost: 9.99,
        categoryId: seedData.categoryIds.развлечения,
        sourceId: seedData.sourceIds.вивид,
        period: 1,
        firstDate,
        active: true,
        projectId: seedData.projectId,
      },
    });
    await page.goto('/transactions');

    // Open sidebar and make it dirty
    await page.getByRole('button', { name: 'Добавить' }).click();
    const form = page.getByRole('form', { name: 'Форма транзакции' });
    await form.getByLabel('Комментарий').fill('Черновик');

    // Enable upcoming subscriptions
    await page.getByText(/^Ещё/).hover();
    await page.getByRole('button', { name: 'Показать в таблице' }).click();

    const upcomingRow = await findTransactionRow(page, {
      name: 'Спотифай',
      categoryId: seedData.categoryIds.развлечения,
    });

    await upcomingRow
      .getByRole('button', { name: 'Создать транзакцию' })
      .dispatchEvent('click');

    // Exactly one confirmation modal — not two
    await expect(
      page.getByRole('heading', { name: 'Несохранённые изменения' }),
    ).toHaveCount(1);

    // Confirm — discard unsaved changes and create the transaction.
    // A hover tooltip overlays the button; dispatchEvent bypasses pointer-events.
    await page.getByRole('button', { name: 'Отменить' }).dispatchEvent('click');
    await page.waitForLoadState('networkidle');

    // The new transaction is now open in the sidebar
    await expect(form.getByLabel('Комментарий')).toHaveValue('Спотифай');

    // Upcoming row replaced by a real transaction row (no upcoming icon)
    await expect(
      upcomingRow.getByRole('img', { name: 'Предстоящая подписка' }),
    ).toHaveCount(0);
  });
});

test.describe('Saving spendings', () => {
  // Case 13 — create a from-savings transaction
  // Asserts: event select visible, category hidden for single-category event,
  // category visible for multi-category event, completed event absent,
  // row excluded from expense grand total, group rows appear under subcategory grouping.
  test('create a from-savings transaction: event select, hidden/visible category, completed event absent, excluded from expense total, group rows appear', async ({
    page,
    seedData,
  }) => {
    // Pre-seed: one FROM_SAVINGS transaction (Event A, single category)
    // and one regular expense to anchor the expense grand total.
    await testPrisma.expense.create({
      data: {
        name: 'Предоплата',
        cost: -100,
        date: new Date(TODAY_YEAR, TODAY_MONTH, TODAY_DAY),
        categoryId: seedData.categoryIds.изСбережений,
        savingSpendingCategoryId: seedData.savingSpendingCategoryIds.общее,
        projectId: seedData.projectId,
      },
    });
    await testPrisma.expense.create({
      data: {
        name: 'Обед',
        cost: -50,
        date: new Date(TODAY_YEAR, TODAY_MONTH, TODAY_DAY),
        categoryId: seedData.categoryIds.продукты,
        projectId: seedData.projectId,
      },
    });
    await page.goto('/transactions');

    // Pre-seeded FROM_SAVINGS row is visible (hasText matches "Отпуск Рим 2025 - Общее (Предоплата)")
    await findTransactionRow(page, {
      name: 'Предоплата',
      categoryId: seedData.categoryIds.изСбережений,
    });

    const form = page.getByRole('form', { name: 'Форма транзакции' });
    await page.getByRole('button', { name: 'Добавить' }).click();

    // Switch to "Из сбережений" type
    await page
      .getByRole('radiogroup', { name: 'Тип' })
      .locator('input[value="fromSavings"]')
      .dispatchEvent('click');

    // "Событие" select appears; saving-spending category not shown yet
    await expect(form.getByRole('combobox', { name: 'Событие' })).toBeVisible();
    await expect(
      form.getByRole('combobox', { name: 'Категория' }),
    ).not.toBeVisible();

    // Completed event is absent from the dropdown
    await form.getByRole('combobox', { name: 'Событие' }).click();
    await expect(
      page.getByRole('option', { name: 'Новый телевизор', exact: true }),
    ).toHaveCount(0);

    // Select Event A (single category) — category select stays hidden
    await page.getByRole('option', { name: 'Отпуск Рим 2025' }).click();
    await expect(
      form.getByRole('combobox', { name: 'Категория' }),
    ).not.toBeVisible();

    // Select Event B (multiple categories) — category select appears
    await selectOption(page, 'Событие', 'Переезд 2026');
    await expect(
      form.getByRole('combobox', { name: 'Категория' }),
    ).toBeVisible();
    await selectOption(page, 'Категория', 'Залог');

    await form.getByLabel('Сумма (€)').fill('200');
    await form.getByRole('button', { name: 'Добавить' }).click();
    await page.waitForLoadState('networkidle');

    // New row appears under Из сбережений, grouped under Event B
    const newRow = await findTransactionRow(page, {
      categoryId: seedData.categoryIds.изСбережений,
      subcategoryId: seedData.savingSpendingIds.переезд2026,
    });
    await expect(newRow.getByText('-€200.00')).toBeVisible();

    // Expense grand total (depth=0 "Расход" row) is unchanged — FROM_SAVINGS is excluded.
    // Seed includes Transport (-€50.00 current month) + Обед (-€50.00) = -€100.00 total.
    const расходAggRow = page
      .locator(`.${transactionNameCellClass}[data-testing-depth="0"]`, {
        hasText: 'Расход',
      })
      .locator('xpath=ancestor::tr');
    await expect(расходAggRow.getByText('-€100.00').first()).toBeVisible();

    // Из сбережений group row shows no total at all — from-savings is excluded from totals.
    const изСбереженийAggRow = page
      .locator(`.${transactionNameCellClass}[data-testing-depth="1"]`, {
        hasText: 'Из сбережений',
      })
      .locator('xpath=ancestor::tr');
    await expect(изСбереженийAggRow).toBeVisible();
    await expect(изСбереженийAggRow.getByText(/€/)).toHaveCount(0);

    // Group by subcategories: event group rows appear for both pre-seeded (Event A)
    // and new (Event B), neither displaying a total.
    await page.getByLabel('Сгруппировать по подкатегориям').click();

    const eventAAggRow = page
      .locator(`.${transactionNameCellClass}[data-testing-depth="2"]`, {
        hasText: 'Отпуск Рим 2025',
      })
      .locator('xpath=ancestor::tr');
    await expect(eventAAggRow).toBeVisible();
    await expect(eventAAggRow.getByText(/€/)).toHaveCount(0);

    const eventBAggRow = page
      .locator(`.${transactionNameCellClass}[data-testing-depth="2"]`, {
        hasText: 'Переезд 2026',
      })
      .locator('xpath=ancestor::tr');
    await expect(eventBAggRow).toBeVisible();
    await expect(eventBAggRow.getByText(/€/)).toHaveCount(0);
  });

  // Case 14 — edit a from-savings transaction that was linked to a completed event.
  // Asserts: completed event shown as initial value, category select updates on event change,
  // auto-save moves the row to the new event's subcategory group.
  test('edit from-savings transaction linked to completed event: initial value preserved, category select updates on event change', async ({
    page,
    seedData,
  }) => {
    await testPrisma.expense.create({
      data: {
        name: 'Ноутбук',
        cost: -200,
        date: new Date(TODAY_YEAR, TODAY_MONTH, TODAY_DAY),
        categoryId: seedData.categoryIds.изСбережений,
        savingSpendingCategoryId:
          seedData.savingSpendingCategoryIds.электроника,
        projectId: seedData.projectId,
      },
    });
    await page.goto('/transactions');

    // Open the transaction (hasText matches "Новый телевизор - Электроника (Ноутбук)")
    const row = await findTransactionRow(page, {
      name: 'Ноутбук',
      categoryId: seedData.categoryIds.изСбережений,
    });
    await row.getByRole('button', { name: 'Редактировать' }).click();

    const form = page.getByRole('form', { name: 'Форма транзакции' });

    // Completed event is preserved as the initial "Событие" value
    await expect(form.getByRole('combobox', { name: 'Событие' })).toHaveValue(
      'Новый телевизор',
    );

    // Category select hidden — Event C has only one category
    await expect(
      form.getByRole('combobox', { name: 'Категория' }),
    ).not.toBeVisible();

    // Switch to Event B (multiple categories) — category select appears
    await selectOption(page, 'Событие', 'Переезд 2026');
    await expect(
      form.getByRole('combobox', { name: 'Категория' }),
    ).toBeVisible();

    // Select a category — auto-save fires; row moves to Event B subcategory
    await selectOption(page, 'Категория', 'Залог');
    await findTransactionRow(page, {
      name: 'Ноутбук',
      categoryId: seedData.categoryIds.изСбережений,
      subcategoryId: seedData.savingSpendingIds.переезд2026,
    });
  });

  // Case 15 — change transaction type from "from savings" to expense.
  // Asserts: row moves to the expense category section; Из сбережений section becomes empty.
  test('change from-savings type to expense: transaction moves to expense section', async ({
    page,
    seedData,
  }) => {
    await testPrisma.expense.create({
      data: {
        name: 'Мебель',
        cost: -500,
        date: new Date(TODAY_YEAR, TODAY_MONTH, TODAY_DAY),
        categoryId: seedData.categoryIds.изСбережений,
        savingSpendingCategoryId: seedData.savingSpendingCategoryIds.общее,
        projectId: seedData.projectId,
      },
    });
    await page.goto('/transactions');

    const row = await findTransactionRow(page, {
      name: 'Мебель',
      categoryId: seedData.categoryIds.изСбережений,
    });
    await row.getByRole('button', { name: 'Редактировать' }).click();

    // Switch to expense type
    await page
      .getByRole('radiogroup', { name: 'Тип' })
      .locator('input[value="expense"]')
      .dispatchEvent('click');

    // Select an expense category to make the form valid — auto-save fires after this
    await selectOption(page, 'Категория', 'Продукты');

    // Row moves from Из сбережений to Продукты (cost now counts toward expense totals)
    const expenseRow = await findTransactionRow(page, {
      name: 'Мебель',
      categoryId: seedData.categoryIds.продукты,
    });
    await expect(expenseRow.getByText('-€500.00')).toBeVisible();

    // Из сбережений section is now empty
    await expect(
      page.locator(
        `.${transactionNameCellClass}[data-testing-category-id="${seedData.categoryIds.изСбережений}"]`,
      ),
    ).toHaveCount(0);
  });
});
