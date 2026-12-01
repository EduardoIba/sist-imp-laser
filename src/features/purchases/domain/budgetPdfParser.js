const tableHeader =
  /(?:descri|produto|item).*(?:qtd|quant|qtde|quantidade)|(?:qtd|quant|qtde|quantidade).*(?:descri|produto|item)/i;
const endOfItems =
  /^(?:subtotal|total\s+(?:geral|do\s+pedido)|valor\s+total|frete|observa[cç][oõ]es)\b/i;

function numericValue(token) {
  const value = String(token)
    .replace(/^R\$\s*/i, '')
    .replace(/R\$/gi, '');
  if (!/^[-+]?\d[\d.,]*$/.test(value)) return null;
  const normalized = value.includes(',')
    ? value.replaceAll('.', '').replace(',', '.')
    : /^\d{1,3}(?:\.\d{3})+$/.test(value)
      ? value.replaceAll('.', '')
      : value;
  const number = Number(normalized);
  return Number.isFinite(number) ? number : null;
}

export function extractBudgetLines(textLines) {
  const lines = textLines.map((line) => line.replace(/\s+/g, ' ').trim()).filter(Boolean);
  const headerIndex = lines.findIndex((line) => tableHeader.test(line));
  if (headerIndex < 0) return [];

  const extracted = [];
  for (const rawText of lines.slice(headerIndex + 1)) {
    if (endOfItems.test(rawText)) break;
    const tokens = rawText.split(' ');
    const numbers = tokens
      .map((token, index) => ({ index, value: numericValue(token) }))
      .filter((entry) => entry.value !== null);
    if (numbers.length < 3) continue;

    const fields = numbers.slice(-3);
    const [quantity, unitPrice, lineTotal] = fields.map((entry) => entry.value);
    const descriptionTokens = tokens.slice(0, fields[0].index);
    if (!descriptionTokens.some((token) => /[a-zÀ-ÿ]/i.test(token)) || quantity <= 0) continue;

    let supplierCode = '';
    if (descriptionTokens.length > 1 && /^[\w./-]+$/.test(descriptionTokens[0])) {
      supplierCode = descriptionTokens.shift();
    }
    const description = descriptionTokens.join(' ').trim();
    if (!description) continue;
    const difference = Math.abs(quantity * unitPrice - lineTotal);
    const confidence = difference <= Math.max(0.02, lineTotal * 0.005) ? 'high' : 'low';
    extracted.push({
      supplierCode,
      description,
      quantity: String(quantity),
      unitPrice: String(unitPrice),
      lineTotal: String(lineTotal),
      rawText,
      confidence,
      requiresReview: true,
    });
  }
  return extracted;
}
