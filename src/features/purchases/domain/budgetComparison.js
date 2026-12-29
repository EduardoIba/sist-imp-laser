import {
  budgetAffinity,
  budgetIdentity,
  budgetDescriptionDiffers,
  productText,
  technicalKey,
} from './budgetIdentity.js';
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

export function confirmedBudgetDescriptions(budgets, requests, supplierId, companyId) {
  const requestsById = new Map(requests.map((request) => [request.id, request]));
  return budgets
    .filter(
      (budget) =>
        budget.supplier_id === supplierId && (!companyId || budget.company_id === companyId),
    )
    .flatMap((budget) =>
      (budget.items || []).flatMap((item) => {
        return (item.splits ?? [{ requestId: item.matched_request_id }]).flatMap(
          ({ requestId }) => {
            const request = requestsById.get(requestId);
            if (
              companyId &&
              (request?.company_id !== companyId || request.supplier_id !== supplierId)
            )
              return [];
            return ['accepted', 'corrected'].includes(item.decision) && request
              ? [
                  {
                    original: normalizeProductText(
                      item.source_values?.description ?? item.description,
                    ),
                    code: normalizeProductText(item.supplier_code),
                    requested: normalizeProductText(request.description),
                    budgetId: budget.id,
                  },
                ]
              : [];
          },
        );
      }),
    );
}

export function compareExtractedBudgetLines(candidates, demand, confirmations = []) {
  const identities = demand.map((request) =>
    budgetIdentity(request.description, request.supplier_code),
  );
  const suggestions = candidates.map((candidate) => {
    const identity = budgetIdentity(candidate.description, candidate.supplierCode);
    const described = budgetIdentity(candidate.description);
    const known = confirmations.filter(
      (entry) =>
        productText(entry.original) === productText(candidate.description) &&
        (!entry.code || entry.code === normalizeProductText(candidate.supplierCode)),
    );
    const references = new Set(known.map((entry) => entry.requested));
    const distinct = new Set(
      [...references].map((value) => {
        const p = budgetIdentity(value);
        return p.models.length ? technicalKey(p) : value;
      }),
    );
    const matches = demand.filter((request, index) => {
      const code = normalizeProductText(candidate.supplierCode);
      if (code && request.supplier_code && normalizeProductText(request.supplier_code) !== code)
        return false;
      if (
        described.models.length &&
        identities[index].models.length &&
        budgetAffinity(described, identities[index]) === 'conflict' &&
        // A composite reference can carry the short model alongside a longer SKU.
        !budgetIdentity(candidate.supplierCode).models.some((model) => {
          const parts = /^([A-Z]+)([0-9]{3,}(?:XL)?)$/.exec(model);
          return parts && described.models.includes(parts[1] + '1000' + parts[2]);
        })
      )
        return false;
      const affinity = budgetAffinity(identity, identities[index]);
      if (affinity === 'conflict') return false;
      const type = compareProductDescriptions(candidate.description, request.description);
      return (
        references.has(normalizeProductText(request.description)) ||
        type === 'exact' ||
        type === 'suggested' ||
        (code &&
          [request.description, request.supplier_code].some(
            (value) => normalizeProductText(value) === code,
          )) ||
        affinity === 'model' ||
        affinity === 'attributes'
      );
    });
    const technical = matches.map((r) => budgetIdentity(r.description, r.supplier_code));
    const historyConflict =
      distinct.size > 1 ||
      (distinct.size === 1 &&
        matches.some((r) => {
          const p = budgetIdentity(r.description);
          return !distinct.has(
            p.models.length ? technicalKey(p) : normalizeProductText(r.description),
          );
        }));
    const sameProduct =
      matches.length > 1 &&
      !historyConflict &&
      technical.every(
        (p) =>
          ['model', 'attributes'].includes(budgetAffinity(identity, p)) &&
          p.colors.length === identity.colors.length &&
          p.family === identity.family,
      ) &&
      new Set(technical.map((p) => technicalKey(p))).size === 1;
    const ambiguous = matches.length > 1 || historyConflict;
    const request = !ambiguous && matches.length === 1 ? matches[0] : null;
    const confirmed =
      request &&
      known.find((entry) => entry.requested === normalizeProductText(request.description));
    const matchType =
      request && compareProductDescriptions(candidate.description, request.description);
    return {
      ...candidate,
      suggestedRequest: request,
      alternatives: matches,
      sameProduct,
      matchReason: historyConflict
        ? 'Histórico divergente. Revise a equivalência.'
        : sameProduct
          ? 'Mesmo produto em várias solicitações. Confira o rateio.'
          : ambiguous
            ? 'Mais de uma correspondência ou histórico divergente.'
            : !request
              ? 'Sem vínculo seguro. Confira modelo, cor, capacidade, marca e versão.'
              : confirmed
                ? 'Vínculo confirmado anteriormente para este fornecedor.'
                : matchType === 'exact'
                  ? 'Descrição idêntica.'
                  : identity.models.length
                    ? 'Referência ou modelo compatível.'
                    : 'Família e características compatíveis.',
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
  // Two PDF rows can be alternatives or split deliveries. Never choose the
  // allocation based on row order or on a coincidental quantity match.
  const counts = new Map();
  for (const { suggestedRequest } of suggestions) {
    if (suggestedRequest)
      counts.set(suggestedRequest.id, (counts.get(suggestedRequest.id) ?? 0) + 1);
  }
  return suggestions.map((line) =>
    counts.get(line.suggestedRequest?.id) > 1
      ? {
          ...line,
          suggestedRequest: null,
          ambiguous: true,
          matchConfidence: 'ambiguous',
          matchReason: 'Várias linhas disputam a mesma solicitação.',
          confirmedBudgetId: undefined,
          quantityDifference: null,
        }
      : line,
  );
}

export function reconcileBudgetCandidates(candidates, savedItems, manualSources = new Map()) {
  const pending = savedItems.filter((item) => item.decision === 'pending');
  const confirmed = new Set(savedItems.map((item) => item.confirmed_source_key).filter(Boolean));
  const manual = savedItems.filter(
    (item) => !item.confirmed_source_key && ['accepted', 'corrected'].includes(item.decision),
  );
  const legacy = [...confirmed].filter((key) => /^\d+:\d+:/.test(key));
  const remaining = candidates.filter((candidate) => {
    if (confirmed.has(candidate.sourceKey)) return false;
    const old = legacy.findIndex(
      (key) =>
        key.replace(/^\d+:\d+:/, '') ===
        (candidate.sourceTextBeforeContinuation ?? candidate.rawText),
    );
    if (old === -1) return true;
    legacy.splice(old, 1);
    return false;
  });
  return remaining
    .map((candidate) => {
      const requestId = candidate.suggestedRequest?.id;
      const possible = manual.filter((item) => {
        const linked =
          (requestId && requestId === item.matched_request_id) ||
          candidate.alternatives?.some((row) => row.id === item.matched_request_id);
        const description = item.corrected_description || item.description;
        return (
          linked ||
          (description &&
            !budgetDescriptionDiffers(candidate.description, description, candidate.supplierCode))
        );
      });
      if (possible.length) {
        const [item] = possible;
        const unique =
          possible.length === 1 &&
          requestId &&
          requestId === item.matched_request_id &&
          remaining.filter((row) => row.suggestedRequest?.id === requestId).length === 1;
        if (
          unique &&
          exactDecimalEqual(item.corrected_quantity ?? item.quantity, candidate.quantity) &&
          exactDecimalEqual(item.corrected_unit_price ?? item.unit_price, candidate.unitPrice) &&
          exactDecimalEqual(item.line_total, candidate.lineTotal) &&
          (!item.supplier_code ||
            normalizeProductText(item.supplier_code) ===
              normalizeProductText(candidate.supplierCode)) &&
          compareExtractedBudgetLines(
            [candidate],
            [
              {
                ...candidate.suggestedRequest,
                description: item.corrected_description || item.description,
              },
            ],
          )[0].suggestedRequest
        ) {
          manualSources.set(item.id, candidate);
          return null;
        }
        return {
          ...candidate,
          suggestedRequest: null,
          ambiguous: true,
          matchConfidence: 'ambiguous',
          possibleDuplicate: true,
          matchReason:
            'Já existe uma linha manual para este produto. Confira a linha salva antes de incluir outra.',
        };
      }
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
    })
    .filter(Boolean);
}

export function suggestSplit(quantity, requests) {
  let available = Number(quantity);
  return [...requests]
    .sort(
      (a, b) =>
        Number(a.batch_sequence ?? 0) - Number(b.batch_sequence ?? 0) ||
        String(a.created_at ?? '').localeCompare(String(b.created_at ?? '')) ||
        String(a.id).localeCompare(String(b.id)),
    )
    .map((r) => {
      const amount = Math.max(
        0,
        Math.min(available, Number(r.quantity) - Number(r.alreadyQuoted ?? 0)),
      );
      available -= amount;
      return { requestId: r.id, quantity: amount };
    });
}

export function compareBudget(budget, requests) {
  if (!budget) return { demand: [], lines: [], missing: [] };
  const demand = requests.filter(
    (row) =>
      row.batch_id &&
      (budget.batch_ids ?? [budget.batch_id]).includes(row.batch_id) &&
      row.supplier_id === budget.supplier_id &&
      (!budget.company_id || !row.company_id || row.company_id === budget.company_id) &&
      (!row.status || row.status === 'open'),
  );
  const byId = new Map(demand.map((row) => [row.id, row]));
  const quotedLines = new Map();
  const seen = new Set();
  const lines = (budget.items || [])
    .filter((item) => {
      if (item.id == null) return true;
      if (seen.has(item.id)) return false;
      seen.add(item.id);
      return true;
    })
    .map((item) => {
      const request = byId.get(item.matched_request_id);
      const quantity = item.corrected_quantity ?? item.quantity;
      const description = item.corrected_description || item.description;
      const price = item.corrected_unit_price ?? item.unit_price;
      if (request && ['accepted', 'corrected'].includes(item.decision) && quantity != null) {
        for (const split of item.splits ?? [{ requestId: request.id, quantity }]) {
          if (!byId.has(split.requestId)) continue;
          const items = quotedLines.get(split.requestId) ?? [];
          items.push(split.quantity);
          quotedLines.set(split.requestId, items);
        }
      }
      function differences(row) {
        return {
          priceDifference:
            row?.quoted_unit_price != null &&
            price != null &&
            !exactDecimalEqual(price, row.quoted_unit_price),
          descriptionDifference:
            !!row && budgetDescriptionDiffers(description, row.description, item.supplier_code),
        };
      }
      const splits = item.splits?.map((part) => ({
        ...part,
        ...differences(byId.get(part.requestId)),
      }));
      const comparisons = splits ?? [differences(request)];
      const calculatedTotal = calculateBudgetLine(quantity, price);
      const totalDifference = budgetLineDifference(quantity, price, item.line_total);
      return {
        ...item,
        request,
        calculatedTotal,
        totalDifference,
        pdfTotalDifference: totalDifference != null && totalDifference !== '0.00',
        ...(splits && { splits }),
        priceDifference: comparisons.some((c) => c.priceDifference),
        descriptionDifference: comparisons.some((c) => c.descriptionDifference),
      };
    });
  const quoted = new Map(
    [...quotedLines].map(([id, values]) => [id, formatScaled(sumQuantities(values), 4)]),
  );
  const quotedQuantity = (id) => quoted.get(id) ?? '0';
  return {
    demand,
    quoted,
    missing: demand
      .map((request) => ({ request, quoted: Number(quotedQuantity(request.id)) }))
      .filter(
        ({ request }) =>
          quantityDifference(quotedQuantity(request.id), request.quantity) &&
          Number(quotedQuantity(request.id)) < Number(request.quantity),
      ),
    lines: lines.map((line) => ({
      ...line,
      commercialDifference: (line.splits ?? [{ requestId: line.request?.id }]).some(
        ({ requestId }) => {
          const row = byId.get(requestId);
          return row && quantityDifference(quotedQuantity(requestId), row.quantity);
        },
      ),
    })),
  };
}
