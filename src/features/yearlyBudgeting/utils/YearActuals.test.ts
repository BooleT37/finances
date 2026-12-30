import { makeCategory, makeComponent, makeTransaction } from '../testFactories';
import { YearActuals, type YearFigures } from './YearActuals';

const toNumbers = ({ total, monthlyAverage }: YearFigures) => ({
  total: total.toNumber(),
  monthlyAverage: monthlyAverage.toNumber(),
});

describe('YearActuals', () => {
  it('averages over counted months, including those without spending in the category', () => {
    const actuals = new YearActuals(
      [makeTransaction('2023-01-05', -100), makeTransaction('2023-02-05', -50)],
      [makeCategory({ id: 1 })],
      [0, 1, 2],
    );
    expect(toNumbers(actuals.getCategory(1))).toEqual({
      total: -150,
      monthlyAverage: -50,
    });
  });

  it('keeps months that are not counted in the total but not in the average', () => {
    const actuals = new YearActuals(
      [makeTransaction('2023-01-05', -100), makeTransaction('2023-02-05', -50)],
      [makeCategory({ id: 1 })],
      [0],
    );
    expect(toNumbers(actuals.getCategory(1))).toEqual({
      total: -150,
      monthlyAverage: -100,
    });
  });

  it('returns a zero average when no months are counted', () => {
    const actuals = new YearActuals(
      [makeTransaction('2023-01-05', -100)],
      [makeCategory({ id: 1 })],
      [],
    );
    expect(actuals.getCategory(1).monthlyAverage.toNumber()).toBe(0);
  });

  it('separates subcategories from the rest of the category', () => {
    const actuals = new YearActuals(
      [
        makeTransaction('2023-01-05', -40, { subcategoryId: 10 }),
        makeTransaction('2023-01-05', -5),
      ],
      [makeCategory({ id: 1, subcategories: [{ id: 10, name: 'Рынок' }] })],
      [0],
    );
    expect(actuals.getSubcategory(1, 10).total.toNumber()).toBe(-40);
    expect(actuals.getSubcategory(1, null).total.toNumber()).toBe(-5);
  });

  describe('getSubscription', () => {
    it('sums only payments of the subscription in the given category', () => {
      const actuals = new YearActuals(
        [
          makeTransaction('2023-01-05', -12, { subscriptionId: 101 }),
          makeTransaction('2023-02-05', -12, { subscriptionId: 101 }),
          makeTransaction('2023-02-05', -7, {
            subscriptionId: 101,
            categoryId: 2,
          }),
          makeTransaction('2023-02-05', -99, { subscriptionId: 102 }),
          makeTransaction('2023-02-05', -99),
        ],
        [makeCategory({ id: 1 }), makeCategory({ id: 2 })],
        [0, 1],
      );
      expect(toNumbers(actuals.getSubscription(101, 1, null))).toEqual({
        total: -24,
        monthlyAverage: -12,
      });
    });

    it('leaves out components of a split payment', () => {
      const actuals = new YearActuals(
        [
          makeTransaction('2023-01-05', -50, {
            subscriptionId: 101,
            components: [makeComponent(-38)],
          }),
        ],
        [makeCategory({ id: 1 })],
        [0],
      );
      expect(actuals.getSubscription(101, 1, null).total.toNumber()).toBe(-12);
    });
  });
});
