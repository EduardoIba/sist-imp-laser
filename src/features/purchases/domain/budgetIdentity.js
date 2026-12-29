import { normalizeProductText } from '../../../shared/domain/productIdentity.js';

const aliases = new Map();
for (const group of [
  'UNIVERSAL UNI',
  'PRETO BLACK BK K',
  'CIANO CYAN CY C',
  'MAGENTA MG M',
  'AMARELO YELLOW YL Y',
  'COLORIDO COLORS COLOR CL TRICOLOR',
  'AZUL BLUE',
  'VERMELHO RED',
  'VERDE GREEN',
  'LARANJA ORANGE',
  'BRANCO BRANCA WHITE',
  'CINZA GREY GRAY',
  'ROSA PINK',
  'VIOLETA VIOLET ROXO PURPLE',
  'MARROM BROWN',
  'CLARO CLARA LIGHT',
  'ESCURO ESCURA DARK',
  'CARTUCHO CART',
  'XF XFULL',
  'PRESSAO PRESSURE PRESSOR',
  'ROLO ROLLER',
  'SOLUCAO SOL',
  'PIGMENTADA PIGMENTO PIGMENT',
]) {
  const [canonical, ...others] = group.split(' ');
  for (const alias of others) aliases.set(alias, canonical);
}
const colors = [
  'PRETO',
  'CIANO',
  'MAGENTA',
  'AMARELO',
  'COLORIDO',
  'AZUL',
  'VERMELHO',
  'VERDE',
  'LARANJA',
  'BRANCO',
  'CINZA',
  'ROSA',
  'VIOLETA',
  'MARROM',
];
const families = ['CARTUCHO', 'ROLO', 'TONER', 'SOLUCAO', 'CILINDRO', 'PELICULA', 'FUSOR', 'TINTA'];
const variants = [
  'CLARO',
  'ESCURO',
  'LM',
  'LC',
  'CORANTE',
  'PIGMENTADA',
  'ORIGINAL',
  'COMPATIVEL',
  'XL',
  'XXL',
  'PLUS',
  'PRO',
  'MAX',
];

// Show the buyer exactly the commercial wording submitted to the existing RPC.
// Keep the PDF's original wording separately for audit and reprocessing.
export function commercialDescription(value) {
  if (!/^\s*cart(?:ucho)?\.?\s+de\s+toner\b/i.test(value ?? '')) return value;
  return value.replace(/^\s*cart(?:ucho)?\.?\s+de\s+/i, '').replace(/\bc\/\s+/gi, 'COM ');
}

// Keep vendor SKUs opaque. Only join known model prefixes in product descriptions.
export function productText(value) {
  let text = normalizeProductText(commercialDescription(value))
    .replace(/[‐‑‒–—]/g, '-')
    .replace(/\bPTC-TONER\b/g, 'PTC TONER')
    .replace(/\b(CB|CE|TN)[\s-]+(\d{3,5}[A-Z0-9]*)\b/g, '$1$2')
    .replace(/\b([A-Z]+\d{3,5})[ -]([AX])\b/g, '$1$2');
  if (/\bLAMINA\b/.test(text)) text = text.replace(/\bHP-?(\d{3,5})\b/g, 'HP $1');
  return text.replace(/^(TONER (?:HP )?)285A\b/, '$1CE285A');
}

function tokens(value) {
  return (
    normalizeProductText(commercialDescription(value))
      .replace(/\bTN[\s-]+(\d{3,5})\b/g, 'TN$1')
      .replace(/\bTN217\s*\/\s*(?:TN)?213\b/g, 'TN217')
      .replace(/(\d)\s+K\b/g, '$1K')
      .replace(
        /\b(\d+)[.,](\d{1,3})\s*L\b/g,
        (_, whole, fraction) => Number(whole) * 1000 + Number(fraction.padEnd(3, '0')) + 'ML',
      )
      .replace(/\bC\//g, ' ')
      .replace(/-([A-Z]+)\b/g, (suffix, word) =>
        colors.includes(aliases.get(word) ?? word) ? ' ' + word : suffix,
      )
      .replace(/([A-Z0-9])-(?=[A-Z0-9])/g, '$1')
      .replace(/(\d)\s+(ML|L|KG|G|XL|XXL)\b/g, '$1$2')
      .replace(/(\d),(\d+)(ML|G|KG|K)\b/g, '$1.$2$3')
      .match(/\d+\.\d+(?:ML|G|KG|K)\b|[A-Z0-9]+/g)
      ?.map((word) => aliases.get(word) ?? word) ?? []
  );
}

export function budgetIdentity(description, code) {
  const text = productText(description);
  const words = new Set([...tokens(code), ...tokens(text)]);
  const component = text.match(
    /\b(CHIP|CILINDRO|DRUM|FUSOR|ROLO|ROLLER|LAMINA|PELICULA|ENGRENAGEM|UNIDADE DE IMAGEM|REFIL|PO DE TONER|TINTA)\b/,
  )?.[0];

  const pick = (list) => list.filter((word) => words.has(word));
  const volumes = [...words].filter((word) => /^\d+(?:\.\d+)?(ML|L|G|KG)$/.test(word));
  const models = [...words].filter((word) => /\d/.test(word) && !volumes.includes(word));
  return {
    words,
    models: models.filter((m) => !/^\d+(?:\.\d+)?K$/.test(m)),
    yields: models.filter((m) => /^\d+(?:\.\d+)?K$/.test(m)),
    printers:
      words.has('TINTA') && words.has('UNIVERSAL')
        ? []
        : pick(['BROTHER', 'HP', 'EPSON', 'CANON', 'SAMSUNG', 'LEXMARK', 'XEROX', 'RICOH']),
    brands: pick(['BYQUALY', 'PREMIUM', 'MULTILASER', 'ELGIN', 'MASTERPRINT', 'CHINAMATE']),
    volumes: [
      ...new Set(
        volumes.map((value) =>
          value.replace(/^(\d+)L$/, (_, litres) => Number(litres) * 1000 + 'ML'),
        ),
      ),
    ],
    colors: pick(colors),
    family:
      (component === 'TINTA' && words.has('CARTUCHO')
        ? 'CARTUCHO'
        : (aliases.get(component) ?? component)) || pick(families)[0],
    variants: [...pick(variants), ...[...words].filter((w) => /^V\d+$/.test(w))],
  };
}

export function budgetAffinity(a, b) {
  if (
    (a.family === 'LAMINA' || b.family === 'LAMINA') &&
    ['DB', 'WB'].some((tag) => a.words.has(tag) !== b.words.has(tag))
  )
    return 'conflict';
  if (a.family && b.family && a.family !== b.family) return 'conflict';
  for (const [first, second] of [
    ['ORIGINAL', 'COMPATIVEL'],
    ['CORANTE', 'PIGMENTADA'],
    ['PRESSAO', 'AQUECIMENTO'],
  ]) {
    if ((a.words.has(first) && b.words.has(second)) || (a.words.has(second) && b.words.has(first)))
      return 'conflict';
  }
  for (const key of ['colors', 'volumes', 'yields', 'printers', 'brands']) {
    if (
      a[key].length > 1 ||
      b[key].length > 1 ||
      (a[key].length && b[key].length && a[key][0] !== b[key][0])
    )
      return 'conflict';
  }
  if (
    b.variants.some((word) => !a.words.has(word)) ||
    a.variants.some(
      (word) =>
        (/^V\d+$/.test(word) ||
          ['XL', 'XXL', 'PLUS', 'PRO', 'MAX', 'CLARO', 'ESCURO', 'LM', 'LC'].includes(word)) &&
        !b.words.has(word),
    )
  )
    return 'conflict';
  if (b.yields.length && !a.yields.length) return 'conflict';
  if (a.models.length && b.models.length) {
    if (b.colors.length > a.colors.length || b.volumes.length > a.volumes.length) return 'none';
    // A bare model can omit the vendor prefix, never a digit or version suffix.
    const agrees = b.models.every((model) =>
      a.models.some(
        (value) =>
          value === model || (/^\d{3,}/.test(model) && value.replace(/^[A-Z]+/, '') === model),
      ),
    );
    return agrees ? 'model' : 'conflict';
  }
  if (a.models.length || b.models.length || !a.family || a.family !== b.family) return 'none';
  const shared = [...b.words].filter(
    (word) =>
      a.words.has(word) &&
      word.length > 1 &&
      !colors.includes(word) &&
      !families.includes(word) &&
      !b.volumes.includes(word) &&
      !['DE', 'DO', 'DA', 'PARA', 'COM', 'SEM', 'UN', 'EM'].includes(word),
  );
  if (
    a.family === 'TINTA' &&
    shared.includes('UNIVERSAL') &&
    a.colors.length &&
    b.colors.length &&
    a.volumes.length &&
    b.volumes.length
  )
    return 'attributes';
  if (a.family === 'SOLUCAO' && shared.includes('LIMPEZA') && a.volumes.length && b.volumes.length)
    return 'attributes';
  return shared.length >= 2 &&
    ((a.colors.length && b.colors.length) || (a.volumes.length && b.volumes.length))
    ? 'attributes'
    : 'none';
}

// A suggestion can be useful even if the buyer still needs to check a variant.
export function budgetDescriptionDiffers(description, requested, code) {
  if (normalizeProductText(description) === normalizeProductText(requested)) return false;
  const a = budgetIdentity(description, code);
  const b = budgetIdentity(requested);
  const affinity = budgetAffinity(a, b);
  if (affinity === 'conflict') return true;
  if (['model', 'attributes'].includes(affinity)) {
    return (
      a.colors.length !== b.colors.length ||
      a.volumes.length !== b.volumes.length ||
      a.variants.some((word) => !b.words.has(word))
    );
  }
  const original = budgetIdentity(description);
  return (
    original.words.size !== b.words.size || [...original.words].some((word) => !b.words.has(word))
  );
}

export function technicalKey(p) {
  return JSON.stringify([
    p.models,
    p.family,
    p.colors,
    p.volumes,
    p.variants,
    p.brands,
    p.printers,
    p.yields,
    ['DB', 'WB'].filter((tag) => p.words.has(tag)),
  ]);
}

export function memoryFor(records, company, supplier) {
  return records
    .filter((r) => r.company_id === company && r.supplier_id === supplier)
    .map((r) => ({
      ...r,
      original: normalizeProductText(r.original),
      code: normalizeProductText(r.code),
      requested: normalizeProductText(r.requested),
    }));
}
