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

const priceFormat = new Intl.NumberFormat('pt-BR', {
  minimumFractionDigits: 2,
  maximumFractionDigits: 6,
});
export function quoteMessage(rows, scope, withPrices) {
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
    const price =
      withPrices && row.quoted_unit_price > 0 ? priceFormat.format(row.quoted_unit_price) : '';
    const identity = JSON.stringify([key, row.product_id, row.supplier_code, row.unit, price]);
    const group = groups.get(identity) ?? { description, quantity: 0, price };
    group.quantity += balance;
    groups.set(identity, group);
  }
  if (!groups.size) return '';
  return [
    'Olá! Poderia verificar a disponibilidade e cotar os produtos abaixo?',
    ...[...groups.values()].map(
      (g) =>
        '- ' +
        g.description +
        ' — ' +
        g.quantity +
        ' un.' +
        (g.price ? ' · R$ ' + g.price + ' / un.' : ''),
    ),
    'Obrigado!',
  ].join('\n');
}
