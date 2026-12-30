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

/**
 * Actual transaction totals for a single year. The average is taken over
 * `countedMonths`, zero values included, so that the averages of categories add
 * up to the average of their group.
 */
export class YearActuals {
  private readonly allMonths: MonthActuals[];
  private readonly countedMonths: MonthActuals[];

  constructor(
    yearTx: Transaction[],
    categories: Category[],
    countedMonths: number[],
  ) {
    const txByMonth = Object.groupBy(yearTx, (tx) => tx.date.month());
    const months = Array.from(
      { length: 12 },
      (_, month) => new MonthActuals(txByMonth[month] ?? [], categories),
    );
    this.allMonths = months;
    this.countedMonths = months.filter((_, month) =>
      countedMonths.includes(month),
    );
  }

  private computeFigures(
    getValue: (month: MonthActuals) => Decimal,
  ): YearFigures {
    return {
      total: decimalSum(...this.allMonths.map(getValue)),
      monthlyAverage: decimalAverage(...this.countedMonths.map(getValue)),
    };
  }

  /** Income + expenses + savings. */
  getTotal(): YearFigures {
    return this.computeFigures((month) => month.getTotal());
  }

  getTotalExpenses(): YearFigures {
    return this.computeFigures((month) => month.getTotalExpenses());
  }

  getTotalIncome(): YearFigures {
    return this.computeFigures((month) => month.getTotalIncome());
  }

  getTotalSavings(): YearFigures {
    return this.computeFigures((month) => month.getTotalSavings());
  }

  getCategory(categoryId: number): YearFigures {
    return this.computeFigures((month) => month.getCategoryTotal(categoryId));
  }

  /** subcategoryId=null → rest row */
  getSubcategory(
    categoryId: number,
    subcategoryId: number | null,
  ): YearFigures {
    return this.computeFigures((month) =>
      month.getSubcategoryTotal(categoryId, subcategoryId),
    );
  }
}
