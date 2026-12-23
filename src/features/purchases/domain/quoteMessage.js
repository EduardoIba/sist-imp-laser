import { formatScaled, scaledDecimal } from './budgetDecimals.js';
export function availableBalance(row) {
  const reserved = (row.reservations ?? []).reduce(
    (sum, v) => sum + Number(v.quantity) - Number(v.purchased_quantity),
    0,
  );
  return Math.max(
    0,
    Math.round((Number(row.quantity) - Number(row.purchased_quantity || 0) - reserved) * 10000) /
      10000,
  );
}

export function quoteMessage(rows, scope) {
  const groups = new Map();
  for (const row of rows) {
    if (
      !scope.batch_id ||
      row.company_id !== scope.company_id ||
      row.batch_id !== scope.batch_id ||
      row.supplier_id !== scope.supplier_id ||
      row.status !== 'open' ||
      row.batch_status !== 'confirmed'
    )
      continue;
    const balance = availableBalance(row);
    if (!(balance > 0)) continue;
    const description = row.description.trim().replace(/\s+/g, ' ');
    const key = description
      .toUpperCase()
      .replace(/\b(BLACK|BK|PRETO)\b/g, 'PRETO')
      .replace(/\b(CYAN|CY|CIANO)\b/g, 'CIANO')
      .replace(/\b(MG|MAGENTA)\b/g, 'MAGENTA')
      .replace(/\b(YL|YELLOW|AMARELO)\b/g, 'AMARELO');
    const value = scaledDecimal(row.quoted_unit_price, 6);
    const price =
      value > 0n
        ? 'R$ ' +
          formatScaled(value, 6, false)
            .replace(/(\.\d{2}\d*?)0+$/, '$1')
            .replace('.', ',')
        : 'A cotar';
    const identity = JSON.stringify([key, row.product_id, row.supplier_code, row.unit, price]);
    const group = groups.get(identity) ?? { description, quantity: 0, price };
    group.quantity += balance;
    groups.set(identity, group);
  }
  if (!groups.size) return '';
  return [
    'Olá! Poderia verificar a disponibilidade e cotar os produtos abaixo?',
    ...[...groups.values()].map(
      (g) => String(g.quantity).padStart(2, '0') + ' un. — ' + g.description + ' — ' + g.price,
    ),
    'Obrigado!',
  ].join('\n');
}
