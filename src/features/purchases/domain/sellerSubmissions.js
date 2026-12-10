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

export const formatSellerMoney = new Intl.NumberFormat('pt-BR', {
  style: 'currency',
  currency: 'BRL',
}).format;

export function editableSellerItem(row) {
  return (
    row.status === 'open' && (row.submission_id ? !row.batch_id : row.batch_status !== 'confirmed')
  );
}
