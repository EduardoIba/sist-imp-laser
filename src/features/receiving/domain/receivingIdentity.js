import {
  budgetIdentity,
  budgetAffinity,
  productText,
} from '../../purchases/domain/budgetIdentity.js';

export function receivingIdentity(description, code) {
  const text = productText(description);
  const identity = budgetIdentity(text, code);
  identity.yieldMark = text
    .toUpperCase()
    .match(/\b\d+(?:[.,]\d+)?\s*(?:K|P[ÁA]G(?:INAS)?|PAGES)\b/)?.[0]
    .replace(/\s/g, '')
    .replace(',', '.');
  if (!identity.family && /\b(?:TN\d{3,5}|CB54[0-3])\b/i.test(text)) identity.family = 'TONER';
  return identity;
}

// Incomplete HP shorthand is an option for human review only.
export function reviewReference(description, request) {
  const fiscal = receivingIdentity(description);
  if (
    /^(PTC[- ])?TONER (COMPATIVEL )?(HP )?CE285A( DER [0-9])?$/.test(productText(description)) &&
    /^(?:TONER (?:HP )?)?CE285$/.test(productText(request)) &&
    fiscal.models.filter((m) => /\d{3}/.test(m)).length === 1 &&
    !fiscal.colors.length &&
    !fiscal.volumes.length &&
    !fiscal.yieldMark &&
    budgetAffinity(fiscal, budgetIdentity('TONER HP CE285A')) === 'model'
  )
    return true;
  return (
    !fiscal.yieldMark &&
    !fiscal.colors.length &&
    !fiscal.volumes.length &&
    fiscal.models.filter((m) => /\d{3}/.test(m)).length === 1 &&
    /\bQ2612-A\b/i.test(description) &&
    /^(?:toner\s+)?2612$/i.test(request?.trim()) &&
    budgetAffinity(fiscal, budgetIdentity('TONER Q2612A')) === 'model'
  );
}
