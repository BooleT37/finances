import type { Category } from '~/features/categories/schema';
import type {
  YearActuals,
  YearFigures,
} from '~/features/yearlyBudgeting/utils/YearActuals';

export interface YearlyBudgetingRow {
  id: string;
  name: string;
  icon: string | null;
  lastYear: YearFigures;
  subRows?: YearlyBudgetingRow[];
}

interface RowNames {
  expenses: string;
  savings: string;
  income: string;
  rest: string;
}

function buildCategoryRow(
  category: Category,
  lastYearActuals: YearActuals,
  restName: string,
): YearlyBudgetingRow {
  const row: YearlyBudgetingRow = {
    id: `category-${category.id}`,
    name: category.name,
    icon: category.icon,
    lastYear: lastYearActuals.getCategory(category.id),
  };
  if (category.subcategories.length === 0) {
    return row;
  }
  return {
    ...row,
    subRows: [
      ...category.subcategories.map((subcategory) => ({
        id: `subcategory-${subcategory.id}`,
        name: subcategory.name,
        icon: null,
        lastYear: lastYearActuals.getSubcategory(category.id, subcategory.id),
      })),
      {
        id: `category-${category.id}-rest`,
        name: restName,
        icon: null,
        lastYear: lastYearActuals.getSubcategory(category.id, null),
      },
    ],
  };
}

export function buildYearlyBudgetingRows(
  categories: Category[],
  lastYearActuals: YearActuals,
  names: RowNames,
): YearlyBudgetingRow[] {
  const buildRows = (groupCategories: Category[]) =>
    groupCategories.map((category) =>
      buildCategoryRow(category, lastYearActuals, names.rest),
    );

  return [
    {
      id: 'expenses',
      name: names.expenses,
      icon: null,
      lastYear: lastYearActuals.getTotalExpenses(),
      subRows: buildRows(
        categories.filter((c) => !c.isIncome && c.type !== 'TO_SAVINGS'),
      ),
    },
    {
      id: 'savings',
      name: names.savings,
      icon: null,
      lastYear: lastYearActuals.getTotalSavings(),
      subRows: buildRows(categories.filter((c) => c.type === 'TO_SAVINGS')),
    },
    {
      id: 'income',
      name: names.income,
      icon: null,
      lastYear: lastYearActuals.getTotalIncome(),
      subRows: buildRows(categories.filter((c) => c.isIncome)),
    },
  ];
}
