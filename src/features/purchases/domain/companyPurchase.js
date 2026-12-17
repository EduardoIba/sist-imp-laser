import { calculateBudgetLine, scaledDecimal } from './budgetDecimals.js';
export function validatePurchase(quantity, input, pending) {
  if (!/^\d+$/.test(quantity) || Number(quantity) <= 0)
    return { error: 'Informe uma quantidade inteira maior que zero.' };
  if (Number(quantity) > pending) return { error: 'Quantidade superior ao saldo a comprar.' };
  const price = input.trim().replace(',', '.');
  const value = scaledDecimal(price, 6);
  if (value == null || value <= 0n || value >= 10n ** 18n)
    return {
      error:
        'Informe um valor unitário positivo menor que um trilhão, com até seis casas decimais.',
    };
  return { price, total: calculateBudgetLine(quantity, price) };
}
