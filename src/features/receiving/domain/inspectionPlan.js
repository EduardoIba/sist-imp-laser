import { receivingIdentity as budgetIdentity } from './receivingIdentity.js';
import { budgetAffinity } from '../../purchases/domain/budgetIdentity.js';
import { checkedQuantity, localCandidates, previewDistribution } from './receivingWorkflow.js';

export const unitary = (unit) => /^(UN|UND|UNID|UNIDADE)$/i.test(unit?.trim());
export const physicalValid = (value, unit) =>
  checkedQuantity(value) && (!unitary(unit) || /^\d+$/.test(String(value)));

export function associate(item, pending, supplier) {
  const options = localCandidates(item, pending, supplier);
  const source = budgetIdentity(item.description, item.supplier_product_code);
  const described = budgetIdentity(item.description);
  const safe =
    options.length > 0 &&
    options.every((row) => {
      const target = budgetIdentity(row.product_name);
      return (
        ['model', 'attributes'].includes(budgetAffinity(source, target)) &&
        target.colors.length === source.colors.length &&
        (source.family !== 'TONER' ||
          (source.volumes.length === target.volumes.length &&
            target.models.every((model) => described.models.includes(model)) &&
            (!described.models.some((m) => /^TN\d/.test(m)) ||
              described.models.filter((m) => /\d{3}/.test(m)).length === 1))) &&
        (source.family !== 'TINTA' ||
          source.colors.length === 1 ||
          item.description.trim().toUpperCase() === row.product_name.trim().toUpperCase()) &&
        (source.family === target.family || (!source.family && !target.family)) &&
        target.models.length <= 1
      );
    });
  const identities = new Set(
    options.map((row) => {
      const p = budgetIdentity(row.product_name);
      return JSON.stringify([p.models, p.family, p.colors, p.volumes, p.variants]);
    }),
  );
  const automatic = safe && identities.size === 1;
  return {
    ...item,
    ambiguous: options.length > 0 && !automatic,
    localRequests: automatic ? options.map((r) => r.request_id) : [],
  };
}
export function inspectPlan(items, pending, products, supplier, recorded) {
  const estimate = !recorded && items.every((i) => i.received === '');
  const input = items.map((i) => ({
    ...i,
    received: estimate
      ? String(i.invoiced_quantity)
      : physicalValid(i.received, i.unit)
        ? i.received
        : '',
  }));
  const rows =
    recorded?.map((row) => ({
      ...pending.find((p) => p.request_id === row.purchase_request_id),
      ...row,
    })) ?? previewDistribution(input, pending, products, supplier);
  const issues = [];
  const seen = new Set();
  for (const item of items) {
    if (!physicalValid(item.received, item.unit)) continue;
    const received = Number(item.received),
      billed = Number(item.invoiced_quantity);
    const distributed = rows
      .filter((r) => r.item_id === item.id)
      .reduce((n, r) => n + Number(r.allocated_quantity), 0);
    const add = (type, n, row) =>
      issues.push({ type, quantity: Number(n.toFixed(4)), item, distributed, row });
    if (received !== billed)
      add(received < billed ? 'shortage' : 'excess', Math.abs(received - billed));
    if (!item.productId && !item.localRequests?.length)
      add(item.ambiguous ? 'ambiguous' : 'unknown', received);
    if (item.productId && item.productId !== item.product_id) add('substitution', received);
    if (received - distributed > 0.00005) add('unassigned', received - distributed);
    const product = products.find((p) => p.id === item.productId);
    if (
      product &&
      (Number(product.package_quantity ?? 1) !== 1 ||
        product.unit?.trim().toUpperCase() !== item.unit?.trim().toUpperCase())
    )
      add('packaging', received);
    for (const r of pending) {
      if (
        r.supplier_id !== supplier ||
        seen.has(r.request_id) ||
        !(
          item.localRequests?.includes(r.request_id) ||
          (item.productId && item.productId === r.product_id)
        )
      )
        continue;
      seen.add(r.request_id);
      const left =
        Number(r.pending_quantity) -
        rows
          .filter((a) => a.purchase_request_id === r.request_id)
          .reduce((n, a) => n + Number(a.allocated_quantity), 0);
      if (left > 0.00005) add('waiting', left, r);
    }
  }
  return { estimate, rows, issues };
}

// The preview, confirmation RPC and saved occurrences use different line keys.
export function groupExceptions(items, issues, alerts, rows) {
  const groups = new Map();
  const lines = new Map(items.map((item) => [item.id, item]));
  function group(id, key = id) {
    if (!groups.has(key)) {
      const item = lines.get(id);
      const distributed = rows
        .filter((r) => r.item_id === id)
        .reduce((sum, r) => sum + Number(r.allocated_quantity), 0);
      groups.set(key, {
        key,
        item,
        distributed,
        difference:
          item && item.received !== ''
            ? Number((Number(item.received) - Number(item.invoiced_quantity)).toFixed(4))
            : null,
        reasons: [],
      });
    }
    return groups.get(key);
  }
  for (const issue of issues) group(issue.item.id).reasons.push({ ...issue, records: [] });
  for (const alert of alerts) {
    const id = alert.invoice_item_id ?? alert.item_id;
    const { item, reasons } = group(id, id ?? alert.id);
    const kind = alert.occurrence_type ?? alert.type;
    const type = kind === 'unknown_product' ? (item?.ambiguous ? 'ambiguous' : 'unknown') : kind;
    let reason = reasons.find((r) => r.type === type);
    if (!reason) {
      const received = alert.received_quantity ?? item?.received;
      const billed = alert.expected_quantity ?? item?.invoiced_quantity;
      const quantity =
        received == null
          ? null
          : ['shortage', 'excess'].includes(type) && billed != null
            ? Math.abs(received - billed)
            : received;
      reason = { type, quantity, records: [] };
      reasons.push(reason);
    }
    reason.records.push(alert);
  }
  return [...groups.values()];
}
