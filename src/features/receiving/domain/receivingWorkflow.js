import { receivingIdentity as budgetIdentity, reviewReference } from './receivingIdentity.js';
import { budgetAffinity } from '../../purchases/domain/budgetIdentity.js';

export function localCandidates(item, pending, supplier) {
  if (item.product_id || item.productId || item.unit?.trim().toUpperCase() !== 'UN') return [];
  const described = budgetIdentity(item.description);
  const fiscal = budgetIdentity(item.description, item.supplier_product_code);
  return pending.filter((row) => {
    const target = budgetIdentity(row.product_name);
    if (
      (described.words.has('LAMINA') || target.words.has('LAMINA')) &&
      ['DB', 'WB'].some((marker) => described.words.has(marker) !== target.words.has(marker))
    )
      return false;
    return (
      row.supplier_id === supplier &&
      !row.product_id &&
      Number(row.pending_quantity) > 0 &&
      (item.company_id == null || row.company_id === item.company_id) &&
      fiscal.yieldMark === target.yieldMark &&
      (reviewReference(item.description, row.product_name) ||
        (!(described.models.length && budgetAffinity(described, target) === 'conflict') &&
          (['model', 'attributes'].includes(budgetAffinity(fiscal, target)) ||
            item.description.trim().toUpperCase() === row.product_name?.trim().toUpperCase())))
    );
  });
}
export function physicalBalance(item, rows) {
  if (!checkedQuantity(item.received)) return null;
  return (
    (Math.round(Number(item.received) * 10000) -
      rows
        .filter((r) => r.item_id === item.id)
        .reduce((sum, r) => sum + Math.round(r.allocated_quantity * 10000), 0)) /
    10000
  );
}
export const number = new Intl.NumberFormat('pt-BR', { maximumFractionDigits: 4 });

export function accessKey(value) {
  return String(value)
    .trim()
    .replace(/[\s.-]/g, '');
}

export function validAccessKey(value) {
  if (!/^\d{44}$/.test(value)) return false;
  const sum = [...value.slice(0, 43)].reduce(
    (total, digit, index) => total + Number(digit) * (2 + ((42 - index) % 8)),
    0,
  );
  const digit = 11 - (sum % 11);
  return Number(value[43]) === (digit > 9 ? 0 : digit);
}

export function checkedQuantity(value) {
  return (
    value !== '' && /^\d+(?:\.\d{1,4})?$/.test(String(value)) && Number.isFinite(Number(value))
  );
}

export function previewDistribution(items, pending, products, supplier) {
  const catalog = new Map(products.map((product) => [product.id, product]));
  const balances = pending
    .filter((row) => row.supplier_id === supplier)
    .sort((a, b) => {
      const lotOrder = a.batch_sequence - b.batch_sequence;
      if (lotOrder) return lotOrder;
      const createdA = a.created_at || '';
      const createdB = b.created_at || '';
      if (createdA || createdB)
        return (
          createdA.localeCompare(createdB) ||
          String(a.request_id || a.id).localeCompare(String(b.request_id || b.id))
        );
      return a.customer_position - b.customer_position || a.item_position - b.item_position;
    })
    .map((row) => ({ ...row, left: Math.round(Number(row.pending_quantity) * 10000) }));
  const rows = [];
  for (const item of [...items].sort((a, b) => a.item_number - b.item_number)) {
    // A null fiscal link is an unmatched item. Only legacy inputs omit the field.
    const candidates = item.localRequests?.length
      ? localCandidates(item, balances, supplier).filter((r) =>
          item.localRequests.includes(r.request_id),
        )
      : [];
    const { product_id: originalProductId = item.productId } = item;
    if (
      !candidates.length &&
      item.productId !== originalProductId &&
      item.substitutionDecision !== 'accepted'
    )
      continue;
    const product = candidates.length
      ? { unit: item.unit, name: item.description }
      : catalog.get(item.productId);
    if (
      !product ||
      Number(product.package_quantity ?? 1) !== 1 ||
      product.unit.trim().toUpperCase() !== item.unit.trim().toUpperCase() ||
      !checkedQuantity(item.received)
    )
      continue;
    let available = Math.round(
      Math.min(Number(item.received), Number(item.invoiced_quantity ?? item.received)) * 10000,
    );
    for (const row of balances) {
      if (!available) break;
      if (
        !row.left ||
        (candidates.length ? !candidates.includes(row) : row.product_id !== product.id)
      )
        continue;
      const amount = Math.min(row.left, available);
      row.left -= amount;
      available -= amount;
      rows.push({
        ...row,
        purchase_request_id: row.request_id ?? row.purchase_request_id,
        item_id: item.id,
        product_name: product.name,
        allocated_quantity: amount / 10000,
      });
    }
  }
  return rows;
}

export function exportCsv(headers, rows) {
  const encode = (value) => {
    const text = String(value ?? '');
    const safe = /^[\s]*[=+\-@]|^[\t\r\n]/.test(text) ? "'" + text : text;
    return '"' + safe.replaceAll('"', '""') + '"';
  };
  return '\ufeff' + [headers, ...rows].map((row) => row.map(encode).join(';')).join('\r\n');
}
