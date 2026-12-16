const POWERS = [1n, 10n, 100n, 1000n, 10000n, 100000n, 1000000n];

export function scaledDecimal(value, scale) {
  if (!Number.isInteger(scale) || scale < 0 || scale > 6) return null;
  const text = String(value ?? '')
    .trim()
    .replace(',', '.');
  const match = /^(\d+)(?:\.(\d+))?$/.exec(text);
  if (!match || (match[2]?.length ?? 0) > scale) return null;
  return BigInt(match[1]) * POWERS[scale] + BigInt((match[2] || '').padEnd(scale, '0') || '0');
}

export function formatScaled(value, scale, trim = true) {
  if (value == null) return '';
  const negative = value < 0n;
  const absolute = negative ? -value : value;
  const padded = absolute.toString().padStart(scale + 1, '0');
  const whole = scale ? padded.slice(0, -scale) : padded;
  const fraction = scale ? padded.slice(-scale) : '';
  const visibleFraction = trim ? fraction.replace(/0+$/, '') : fraction;
  return `${negative ? '-' : ''}${whole}${visibleFraction ? `.${visibleFraction}` : ''}`;
}

export function exactDecimalEqual(first, second, scale = 6) {
  if (first == null || second == null || first === '' || second === '') return false;
  const a = scaledDecimal(first, scale);
  const b = scaledDecimal(second, scale);
  return a != null && b != null && a === b;
}

export function calculateBudgetLine(quantity, unitPrice) {
  const amount = scaledDecimal(quantity, 4);
  const price = scaledDecimal(unitPrice, 6);
  if (amount == null || price == null) return null;
  const cents = (amount * price + 50000000n) / 100000000n;
  return formatScaled(cents, 2, false);
}

export function budgetLineDifference(quantity, unitPrice, sourceTotal) {
  const calculated = calculateBudgetLine(quantity, unitPrice);
  const original = scaledDecimal(sourceTotal, 2);
  const calculatedCents = scaledDecimal(calculated, 2);
  if (calculated == null || original == null || calculatedCents == null) return null;
  return formatScaled(original - calculatedCents, 2, false);
}

export function sumQuantities(values) {
  return values.reduce((sum, value) => {
    const scaled = scaledDecimal(value, 4);
    return scaled == null ? sum : sum + scaled;
  }, 0n);
}

export function quantityDifference(quantity, requested) {
  const actual = scaledDecimal(quantity, 4);
  const target = scaledDecimal(requested, 4);
  return actual != null && target != null && actual !== target;
}
