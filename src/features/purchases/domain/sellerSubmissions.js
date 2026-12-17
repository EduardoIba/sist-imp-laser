export function parseSellerItems(text) {
  const items = [];
  const rejected = [];
  for (const line of text.split(/\r?\n/)) {
    if (!line.trim()) continue;
    const fields = line.includes('|')
      ? line.split('|').map((field) => field.trim())
      : (line
          .trim()
          .match(/^(\d+(?:[,.]\d{1,4})?)\s+(.+?)\s+(R\$\s*\d+(?:[,.]\d{1,2})?|\d+[,.]\d{1,2})$/)
          ?.slice(1) ?? []);
    const [quantity, description, price] = fields;
    const amount = price?.replace(/^R\$\s*/, '');
    if (
      fields.length !== 3 ||
      !/^\d+(?:[,.]\d{1,4})?$/.test(quantity) ||
      Number(quantity.replace(',', '.')) <= 0 ||
      !description?.trim() ||
      !/^\d+(?:[,.]\d{1,2})?$/.test(amount)
    ) {
      rejected.push(line);
      continue;
    }
    items.push({
      quantity: quantity.replace(',', '.'),
      description: description.trim(),
      unitPrice: amount.replace(',', '.'),
      suggestedSupplierId: '',
    });
  }
  return { items, rejected };
}

export function groupSellerRequests(requests) {
  const groups = new Map();
  for (const row of requests) {
    const key = row.submission_id || row.id;
    if (!groups.has(key)) groups.set(key, { id: key, customer: row.customer_name, rows: [] });
    groups.get(key).rows.push(row);
  }
  return [...groups.values()];
}

export function recentSellerRequests(requests) {
  return groupSellerRequests(requests)
    .map((group) => ({
      ...group,
      createdAt: group.rows.reduce(
        (oldest, row) => Math.min(oldest, Date.parse(row.created_at) || 0),
        Infinity,
      ),
    }))
    .sort((a, b) => b.createdAt - a.createdAt || a.id.localeCompare(b.id));
}

export function assignSuggestedSupplier(items, supplierId, selected = null) {
  return items.map((item) =>
    selected === null || selected.has(item.key)
      ? { ...item, suggestedSupplierId: supplierId }
      : item,
  );
}

export function parseLegacySellerDraft(message, suppliers, sellerName, customerName) {
  const byName = new Map(
    suppliers.flatMap((supplier) =>
      [supplier.legal_name, supplier.trade_name].filter(Boolean).map((name) => [name, supplier.id]),
    ),
  );
  const result = parseMessage(message, {
    sellers: sellerName ? [sellerName] : [],
    suppliers: [...byName.keys()],
  });
  if (!result.items.length || result.review.length) {
    throw new Error(
      'Revise as linhas não reconhecidas na mensagem. Nenhum produto foi adicionado.',
    );
  }
  const customers = new Set(result.items.map((item) => item.client.trim()).filter(Boolean));
  if (
    customers.size > 1 ||
    (customerName.trim() && customers.size && !customers.has(customerName.trim()))
  ) {
    throw new Error('Importe somente os produtos do cliente desta solicitação.');
  }
  return {
    customer: customerName.trim() || [...customers][0] || '',
    items: result.items.map((item) => ({
      description: item.sku,
      quantity: item.quantity,
      unitPrice: item.price,
      suggestedSupplierId: byName.get(item.supplier) || '',
    })),
  };
}

export const formatSellerMoney = new Intl.NumberFormat('pt-BR', {
  style: 'currency',
  currency: 'BRL',
}).format;

export function editableSellerItem(row) {
  return (
    row.status === 'open' &&
    !row.sales_locked &&
    !(Number(row.purchased_quantity) > 0) &&
    !(Number(row.allocated_quantity) > 0) &&
    (!row.batch_id
      ? row.batch_status !== 'confirmed'
      : !row.submission_id && row.batch_status === 'open')
  );
}
import { parseMessage } from './whatsapp.js';

export function canCancelSubmission(group) {
  const active = group.rows.filter((row) => row.status !== 'cancelled');
  return active.length > 0 && active.every(editableSellerItem);
}
