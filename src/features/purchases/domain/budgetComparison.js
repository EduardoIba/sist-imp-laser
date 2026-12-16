import {
  compareProductDescriptions,
  normalizeProductText,
} from '../../../shared/domain/productIdentity.js';
import {
  budgetLineDifference,
  calculateBudgetLine,
  exactDecimalEqual,
  quantityDifference,
  sumQuantities,
  formatScaled,
} from './budgetDecimals.js';

export function confirmedBudgetDescriptions(budgets, requests, supplierId) {
  const requestsById = new Map(requests.map((request) => [request.id, request]));
  return budgets
    .filter((budget) => budget.supplier_id === supplierId)
    .flatMap((budget) =>
      (budget.items || []).flatMap((item) => {
        const request = requestsById.get(item.matched_request_id);
        return item.decision === 'accepted' && request
          ? [
              {
                original: normalizeProductText(item.description),
                requested: normalizeProductText(request.description),
                budgetId: budget.id,
              },
            ]
          : [];
      }),
    );
}

export function compareExtractedBudgetLines(candidates, demand, confirmations = []) {
  return candidates.map((candidate) => {
    const known = confirmations.filter(
      (entry) => entry.original === normalizeProductText(candidate.description),
    );
    const references = new Set(known.map((entry) => entry.requested));
    const matches = demand.filter(
      (request) =>
        references.has(normalizeProductText(request.description)) ||
        compareProductDescriptions(candidate.description, request.description) !== 'different',
    );
    const ambiguous = matches.length > 1 || references.size > 1;
    const request = !ambiguous && matches.length === 1 ? matches[0] : null;
    const confirmed =
      request &&
      known.find((entry) => entry.requested === normalizeProductText(request.description));
    const matchType =
      request && compareProductDescriptions(candidate.description, request.description);
    return {
      ...candidate,
      suggestedRequest: request,
      ambiguous,
      confirmedBudgetId: confirmed?.budgetId,
      matchConfidence: ambiguous
        ? 'ambiguous'
        : !request
          ? 'none'
          : confirmed || matchType === 'exact'
            ? 'high'
            : matchType === 'review'
              ? 'low'
              : 'medium',
      quantityDifference:
        request &&
        candidate.quantity !== '' &&
        quantityDifference(candidate.quantity, request.quantity),
    };
  });
}

export function reconcileBudgetCandidates(candidates, savedItems) {
  const pending = savedItems.filter((item) => item.decision === 'pending');
  const confirmed = new Set(savedItems.map((item) => item.confirmed_source_key));
  return candidates
    .filter((candidate) => !confirmed.has(candidate.sourceKey))
    .map((candidate) => {
      const requestId = candidate.suggestedRequest?.id;
      const placeholder =
        requestId && candidates.filter((row) => row.suggestedRequest?.id === requestId).length === 1
          ? pending.filter(
              (item) =>
                item.matched_request_id === requestId &&
                !item.supplier_code &&
                item.quantity == null &&
                item.unit_price == null &&
                item.line_total == null &&
                !item.source_text,
            )
          : [];
      return placeholder.length === 1 ? { ...candidate, id: placeholder[0].id } : candidate;
    });
}

export function compareBudget(budget, requests) {
  if (!budget) return { demand: [], lines: [], missing: [] };
  const demand = requests.filter(
    (row) =>
      budget.batch_id &&
      row.batch_id === budget.batch_id &&
      row.supplier_id === budget.supplier_id &&
      row.status !== 'cancelled',
  );
  const byId = new Map(demand.map((row) => [row.id, row]));
  const quotedLines = new Map();
  const lines = (budget.items || []).map((item) => {
    const request = byId.get(item.matched_request_id);
    const quantity = item.corrected_quantity ?? item.quantity;
    const description = item.corrected_description || item.description;
    const price = item.corrected_unit_price ?? item.unit_price;
    if (request && ['accepted', 'corrected'].includes(item.decision) && quantity != null) {
      const items = quotedLines.get(request.id) ?? [];
      items.push(quantity);
      quotedLines.set(request.id, items);
    }
    const calculatedTotal = calculateBudgetLine(quantity, price);
    const totalDifference = budgetLineDifference(quantity, price, item.line_total);
    return {
      ...item,
      request,
      calculatedTotal,
      totalDifference,
      pdfTotalDifference: totalDifference != null && totalDifference !== '0.00',
      priceDifference:
        request?.quoted_unit_price != null &&
        price != null &&
        !exactDecimalEqual(price, request.quoted_unit_price),
      descriptionDifference:
        request && compareProductDescriptions(description, request.description) !== 'exact',
    };
  });
  const quoted = new Map(
    [...quotedLines].map(([id, values]) => [id, formatScaled(sumQuantities(values), 4)]),
  );
  const quotedQuantity = (id) => quoted.get(id) ?? '0';
  return {
    demand,
    missing: demand
      .map((request) => ({ request, quoted: Number(quotedQuantity(request.id)) }))
      .filter(
        ({ request }) =>
          quantityDifference(quotedQuantity(request.id), request.quantity) &&
          Number(quotedQuantity(request.id)) < Number(request.quantity),
      ),
    lines: lines.map((line) => ({
      ...line,
      commercialDifference:
        line.request && quantityDifference(quotedQuantity(line.request.id), line.request.quantity),
    })),
  };
}
