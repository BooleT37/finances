import Decimal from 'decimal.js';

import { costToDiffString, costToString } from './costToString';

describe('costToString', () => {
  it.each([
    ['0', '€0.00'],
    ['999.99', '€999.99'],
    ['1000', '€1\u202F000.00'],
    ['-28918.94', '-€28\u202F918.94'],
    ['1234567.891', '€1\u202F234\u202F567.89'],
    ['999.999', '€1\u202F000.00'],
    ['1.005', '€1.01'],
    ['-0', '€0.00'],
  ])('formats %s with narrow spaces between thousands', (value, expected) => {
    expect(costToString(new Decimal(value))).toBe(expected);
  });

  it('adds a plus when asked to', () => {
    expect(costToString(1500, { addPlus: true })).toBe('+€1\u202F500.00');
  });
});

describe('costToDiffString', () => {
  it('always shows the sign', () => {
    expect(costToDiffString(1500)).toBe('+€1\u202F500.00');
    expect(costToDiffString(-1500)).toBe('-€1\u202F500.00');
  });
});
