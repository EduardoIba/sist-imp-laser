export function normalizeProductText(value) {
  return String(value ?? '')
    .normalize('NFD')
    .replace(/\p{M}/gu, '')
    .trim()
    .replace(/\s+/g, ' ')
    .toUpperCase();
}

const colors = new Map([
  ['M', 'MAGENTA'],
  ['MAGENTA', 'MAGENTA'],
  ['C', 'CIANO'],
  ['CIANO', 'CIANO'],
  ['CYAN', 'CIANO'],
  ['Y', 'AMARELO'],
  ['AMARELO', 'AMARELO'],
  ['YELLOW', 'AMARELO'],
  ['K', 'PRETO'],
  ['BK', 'PRETO'],
  ['PRETO', 'PRETO'],
  ['BLACK', 'PRETO'],
]);

export function productIdentity(description) {
  const text = normalizeProductText(description);
  const tokens = text.split(' ');
  const referenceTokens = tokens.filter((token) =>
    /^(?:[A-Z]+[\d-][A-Z\d-]*\d[A-Z\d-]*|[A-Z]+\d[A-Z\d]*|\d{3,}(?:\/\d{3,})*)$/.test(token),
  );
  const references = [...new Set(referenceTokens.flatMap((token) => token.split('/')))];
  const reference = references.length === 1 ? references[0] : '';
  const details = references.length
    ? tokens.filter((token) => !referenceTokens.includes(token) && token !== 'REFIL')
    : [];
  const colorTokens = details.filter((token) => colors.has(token));
  const color = colorTokens.length === 1 ? colors.get(colorTokens[0]) : '';
  const variants = details.filter((token) => !colors.has(token)).join(' ');
  return {
    text,
    reference,
    references,
    color,
    variants,
    comparable: Boolean(reference && color && colorTokens.length === 1),
  };
}

export function compareProductDescriptions(first, second) {
  const a = productIdentity(first);
  const b = productIdentity(second);
  if (a.text && a.text === b.text) return 'exact';
  if (
    a.comparable &&
    b.comparable &&
    a.reference === b.reference &&
    a.color === b.color &&
    a.variants === b.variants
  )
    return 'suggested';
  if (
    a.color &&
    a.color === b.color &&
    a.references.some((reference) => b.references.includes(reference))
  ) {
    // Qualificadores de versão conhecidos exigem igualdade para sugerir um produto.
    const versions = (identity) =>
      identity.variants
        .split(' ')
        .filter((word) => /^(?:XL|XXL|PLUS|PRO|MAX|V\d+|REV\d+)$/.test(word))
        .sort()
        .join(' ');
    if (versions(a) === versions(b)) return 'review';
  }
  return 'different';
}

export function productRecognitionLabel(description) {
  const { reference, color } = productIdentity(description);
  return reference && color ? `Referência ${reference} · ${color.toLocaleLowerCase('pt-BR')}` : '';
}
