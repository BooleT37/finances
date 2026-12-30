import Decimal from 'decimal.js';

const NARROW_NO_BREAK_SPACE = '\u202F';

const euroFormat = new Intl.NumberFormat('en-US', {
  style: 'currency',
  currency: 'EUR',
  signDisplay: 'negative',
});

export function costToString(
  value: Decimal | number,
  params: { addPlus: boolean } = { addPlus: false },
): string {
  const parsedValue = new Decimal(value);
  const plus =
    params.addPlus && (parsedValue.isPos() || parsedValue.isZero()) ? '+' : '';
  const formatted = euroFormat
    .format(parsedValue.toDecimalPlaces(2).toNumber())
    .replaceAll(',', NARROW_NO_BREAK_SPACE);
  return `${plus}${formatted}`;
}

export function costToDiffString(value: Decimal | number): string {
  const str = costToString(value);
  const parsedValue = typeof value === 'number' ? new Decimal(value) : value;
  return parsedValue.isNeg() ? str : `+${str}`;
}
