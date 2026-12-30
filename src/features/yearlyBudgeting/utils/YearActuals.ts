import type Decimal from 'decimal.js';

import type { Category } from '~/features/categories/schema';
import type { Transaction } from '~/features/transactions/schema';
import { decimalAverage, decimalSum } from '~/shared/utils/decimalMath';
import { MonthActuals } from '~/shared/utils/MonthActuals';

export interface YearFigures {
  /** Everything in the year, including months that aren't counted. */
  total: Decimal;
  monthlyAverage: Decimal;
}

interface YearMonth {
  transactions: Transaction[];
  actuals: MonthActuals;
}

/**
 * Actual transaction totals for a single year. The average is taken over
 * `countedMonths`, zero values included, so that the averages of categories add
 * up to the average of their group.
 */
export class YearActuals {
  private readonly allMonths: YearMonth[];
  private readonly countedMonths: YearMonth[];

  constructor(
    yearTx: Transaction[],
    categories: Category[],
    countedMonths: number[],
  ) {
    const txByMonth = Object.groupBy(yearTx, (tx) => tx.date.month());
    const months = Array.from({ length: 12 }, (_, month) => {
      const transactions = txByMonth[month] ?? [];
      return {
        transactions,
        actuals: new MonthActuals(transactions, categories),
      };
    });
    this.allMonths = months;
    this.countedMonths = months.filter((_, month) =>
      countedMonths.includes(month),
    );
  }

  private computeFigures(getValue: (month: YearMonth) => Decimal): YearFigures {
    return {
      total: decimalSum(...this.allMonths.map(getValue)),
      monthlyAverage: decimalAverage(...this.countedMonths.map(getValue)),
    };
  }

  /** Income + expenses + savings. */
  getTotal(): YearFigures {
    return this.computeFigures(({ actuals }) => actuals.getTotal());
  }

  getTotalExpenses(): YearFigures {
    return this.computeFigures(({ actuals }) => actuals.getTotalExpenses());
  }

  getTotalIncome(): YearFigures {
    return this.computeFigures(({ actuals }) => actuals.getTotalIncome());
  }

  getTotalSavings(): YearFigures {
    return this.computeFigures(({ actuals }) => actuals.getTotalSavings());
  }

  getCategory(categoryId: number): YearFigures {
    return this.computeFigures(({ actuals }) =>
      actuals.getCategoryTotal(categoryId),
    );
  }

  /** subcategoryId=null → rest row */
  getSubcategory(
    categoryId: number,
    subcategoryId: number | null,
  ): YearFigures {
    return this.computeFigures(({ actuals }) =>
      actuals.getSubcategoryTotal(categoryId, subcategoryId),
    );
  }

  /** Payments of the subscription that were made in the given category. */
  getSubscription(
    subscriptionId: number,
    categoryId: number,
    subcategoryId: number | null,
  ): YearFigures {
    return this.computeFigures(({ transactions }) =>
      decimalSum(
        ...transactions
          .filter(
            (tx) =>
              tx.subscriptionId === subscriptionId &&
              tx.categoryId === categoryId &&
              tx.subcategoryId === subcategoryId,
          )
          .map((tx) =>
            tx.cost.minus(decimalSum(...tx.components.map((c) => c.cost))),
          ),
      ),
    );
  }
}
