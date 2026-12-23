import { budgetIdentity, budgetAffinity } from '../../purchases/domain/budgetIdentity.js';

export function receivingIdentity(description, code) {
  const text = String(description ?? '')
    .replace(/\bPTC-TONER\b/gi, 'PTC TONER')
    .replace(/\bTN[ -]+(\d{3,5}[A-Z0-9]*)\b/gi, 'TN$1');
  const identity = budgetIdentity(text, code);
  const component = text
    .toUpperCase()
    .match(
      /\b(CHIP|CILINDRO|DRUM|FUSOR|ROLO|ROLLER|L[ÂA]MINA|PEL[IÍ]CULA|ENGRENAGEM|UNIDADE DE IMAGEM|REFIL|P[ÓO] DE TONER|TINTA)\b/,
    )?.[0];
  if (component && /\b(?:TONER|TN\d+|CB54[0-3]|Q2612)\b/i.test(text)) identity.family = component;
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
