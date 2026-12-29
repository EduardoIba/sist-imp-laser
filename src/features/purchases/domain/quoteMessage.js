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

const clean = (text) =>
  String(text ?? '')
    .trim()
    .replace(/\s+/g, ' ');
const normalized = (text) => clean(text).toUpperCase();
// Apenas abreviações conhecidas. Preserve prefixos, versões e a ordem dos demais termos.
function canonical(text) {
  return normalized(text)
    .normalize('NFD')
    .replace(/\p{M}/gu, '')
    .replace(/[–—]/g, '-')
    .replace(/\s*\/\s*/g, '/')
    .replace(/\b(TN|CB|CE|CF|Q)\s*-?\s*(?=\d{3,})/g, '$1')
    .replace(/\b(TONER|LAMINA|TINTA|CARTUCHO|DB)\s*-\s*(?=[A-Z0-9])/g, '$1 ')
    .replace(/\s*-\s*(?=(?:BLACK|BK|PRETO|CIANO|CYAN|CY|MAGENTA|MG|YL|YELLOW|AMARELO)\b)/g, ' ')
    .replace(/\/(?=(?:BLACK|BK|PRETO|CIANO|CYAN|CY|MAGENTA|MG|YL|YELLOW|AMARELO)\b)/g, ' ')
    .replace(/\b(BLACK|BK|PRETO)\b/g, 'PRETO')
    .replace(/\b(CYAN|CY|CIANO)\b/g, 'CIANO')
    .replace(/\b(MG|MAGENTA)\b/g, 'MAGENTA')
    .replace(/\b(YL|YELLOW|AMARELO)\b/g, 'AMARELO')
    .replace(/(\d)\s+(ML|KG|G|L|K|PAGINAS)\b/g, '$1$2')
    .replace(/^TONER (?:HP )?(?:CE)?285A$/, 'TONER CE285A');
}

export function quoteLines(rows, scope) {
  const groups = new Map();
  for (const row of rows) {
    if (
      !scope.company_id ||
      !scope.supplier_id ||
      !scope.batch_id ||
      row.company_id !== scope.company_id ||
      row.batch_id !== scope.batch_id ||
      row.supplier_id !== scope.supplier_id ||
      row.status !== 'open' ||
      row.batch_status !== 'confirmed' ||
      (row.unavailable && !row.reservation)
    )
      continue;
    const balance = availableBalance(row);
    if (!(balance > 0)) continue;
    const description = clean(row.description).replace(/\s*[-–—]\s*$/, '');
    if (!description) continue;
    const value = scaledDecimal(row.quoted_unit_price, 6);
    const price =
      value > 0n
        ? 'R$ ' +
          formatScaled(value, 6, false)
            .replace(/(\.\d{2}\d*?)0+$/, '$1')
            .replace('.', ',')
        : 'A cotar';
    const identity = JSON.stringify([
      row.company_id,
      row.batch_id,
      row.supplier_id,
      row.product_id,
      normalized(row.supplier_code),
      normalized(row.unit),
    ]);
    const key = value > 0n ? JSON.stringify([identity, canonical(description), price]) : Symbol();
    const group = groups.get(key) ?? { description, quantity: 0, price };
    group.quantity = Number((group.quantity + balance).toFixed(4));
    groups.set(key, group);
  }
  return [...groups.values()];
}

export function renderQuote(lines, scope) {
  if (!lines.length) return '';
  const header = [
    clean(scope.supplier_name) || 'Fornecedor não identificado',
    clean(scope.company_name) || 'Empresa não identificada',
  ].join(' ');
  return [
    header,
    '',
    'Olá! Poderia verificar a disponibilidade e cotar os produtos abaixo?',
    '',
    ...lines.map(
      (g) => String(g.quantity).padStart(2, '0') + ' un. — ' + g.description + ' — ' + g.price,
    ),
    '',
    'Obrigado!',
  ].join('\n');
}

export function quoteMessage(rows, scope) {
  return renderQuote(quoteLines(rows, scope), scope);
}
