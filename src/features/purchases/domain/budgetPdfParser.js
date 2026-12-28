const endOfItems =
  /^(?:\d+\s+itens|sub[- ]?total|totais|total(?:\s+(?:geral|do\s+pedido|dos\s+produtos))?|valor\s+total|quantidade\s+de\s+itens|frete|prazo\s+de\s+(?:entrega|pagamento)|observa[cç][oõ]es|condi[cç][oõ]es\s+de\s+pagamento)\b/i;
const pageMetadata =
  /^(?:pedido\b|or[cç]amento\b|p[aá]gina\b|cliente\b|vendedor\b|cnpj\b|emiss[aã]o\b|validade\b|tributos\b|base\s+(?:de\s+)?icms\b)/i;
const codeValue = /^[\p{L}\d][\p{L}\d./_+ -]*$/u;

const headerNames = [
  [
    'grossPrice',
    /^(?:(?:VALOR|VLR|VL|PRECO)\s*)?UNIT(?:ARIO)?\s*(?:\+(?:\s*IMP(?:OSTOS)?)?|C\/\s*IMP(?:OSTOS)?)$/,
  ],
  [
    'grossTotal',
    /^(?:(?:VALOR|VLR|VL|PRECO)\s*)?TOTAL\s*(?:\+(?:\s*IMP(?:OSTOS)?)?|C\/\s*IMP(?:OSTOS)?)$/,
  ],
  ['ipiRate', /^(?:%\s*IPI|IPI\s*%)$/],
  ['icmsRate', /^(?:%\s*ICMS|ICMS\s*%)$/],
  [
    'unitPrice',
    /^(?:(?:(?:VALOR|VLR|VL|PRECO)\s*)?(?:UNITARIO|UNIT)|(?:VALOR|VLR|VL|PRECO)\s*UN)(?:\s*R\$)?$/,
  ],
  ['subtotal', /^SUB[- ]?TOTAL$/],
  ['lineTotal', /^(?:(?:VALOR|VLR|VL|PRECO)\s*)?TOTAL(?:\s*(?:BRUTO|LIQUIDO|FINAL|R\$))?$/],
  ['quantity', /^(?:QTD|QTDE|QUANT|QUANTIDADE)(?:\s*(?:PED|PEDIDA|SOLICITADA))?$/],
  ['description', /^(?:DESCRICAO(?:\s+(?:(?:DO|DE)\s+)?(?:PRODUTO|ITEM))?|PRODUTO|MERCADORIA)$/],
  ['supplierCode', /^(?:(?:CODIGO|COD|SKU|REF|REFERENCIA)(?:\s+(?:(?:DO|DE)\s+)?PRODUTO)?)$/],
  ['unit', /^(?:UN|UNID(?:ADE)?|UND)$/],
  [
    'ignored',
    /^%?(?:ITEM|NCM|CFOP|UN|UNID(?:ADE)?|UND|PEDIDO|DESCONTO|DESC|DSC|ICMS?|ICM\s+ST|IPI|ST|PIS|COFINS|ALIQ(?:UOTA)?|TRIBUTOS|FRETE|CST|CEST|EAN|GTIN|EMBALAGEM)$/,
  ],
];

const normalizeHeader = (value) =>
  value
    .normalize('NFD')
    .replace(/\p{M}/gu, '')
    .replace(/\./g, '')
    .replace(/\s+/g, ' ')
    .trim()
    .toUpperCase();

function decimal(value, scale) {
  const text = String(value ?? '')
    .trim()
    .replace(/^R\$\s*/i, '');
  const brazilian = /^\d{1,3}(?:\.\d{3})+(?:,\d+)?$/.test(text);
  const canon = text.includes(',') || brazilian ? text.replaceAll('.', '').replace(',', '.') : text;
  if (
    !/^\d+(?:\.\d+)?$/.test(canon) ||
    (text.includes(',') && !/^(?:\d+|\d{1,3}(?:\.\d{3})+),\d+$/.test(text))
  )
    return '';
  const [whole, fraction = ''] = canon.split('.');
  if (whole.length > 16 || fraction.length > scale) return '';
  return (
    String(BigInt(whole)) + (fraction.replace(/0+$/, '') ? '.' + fraction.replace(/0+$/, '') : '')
  );
}

function scaled(value, scale) {
  const [whole, fraction = ''] = value.split('.');
  return BigInt(whole + fraction.padEnd(scale, '0'));
}

function checkedLine(fields, rawText, pageNumber) {
  const quantity = decimal(fields.quantity, 4);
  const unitPrice = decimal(fields.grossPrice ?? fields.unitPrice, 6);
  const lineTotal = decimal(fields.lineTotal, 2);
  const warnings = [];
  if (!quantity || quantity === '0') warnings.push('Quantidade ausente ou inválida na coluna.');
  if (!unitPrice) warnings.push('Valor unitário ausente ou inválido na coluna.');
  if (!lineTotal) warnings.push('Total ausente ou inválido na coluna.');
  if (!warnings.length) {
    const expected = (scaled(quantity, 4) * scaled(unitPrice, 6) + 50000000n) / 100000000n;
    const difference = expected - scaled(lineTotal, 2);
    if (difference > 1n || difference < -1n) {
      const amount = expected.toString().padStart(3, '0');
      warnings.push(
        `Quantidade × unitário resulta em ${amount.slice(0, -2)},${amount.slice(-2)}. Confira o total do PDF.`,
      );
    } else if (difference !== 0n) {
      warnings.push('Diferença de um centavo. Confira o arredondamento do fornecedor.');
    }
  }
  const result = {
    supplierCode: fields.supplierCode || '',
    description: fields.description,
    ...(fields.unit && { unit: fields.unit }),
    quantity: quantity === '0' ? '' : quantity,
    unitPrice,
    lineTotal,
    ...(fields.grossPrice && { baseUnitPrice: decimal(fields.unitPrice, 6) }),
    ...(fields.ipiRate && { ipiRate: decimal(fields.ipiRate.replace('%', ''), 4) }),
    ...(fields.icmsRate && { icmsRate: decimal(fields.icmsRate.replace('%', ''), 4) }),
    rawText,
    confidence: warnings.length ? 'low' : 'high',
    requiresReview: true,
    ...(pageNumber ? { pageNumber } : {}),
    ...(warnings.length ? { warnings } : {}),
  };
  if (quantity && unitPrice && lineTotal) {
    const calculatedCents = (scaled(quantity, 4) * scaled(unitPrice, 6) + 50000000n) / 100000000n;
    const sourceCents = scaled(lineTotal, 2);
    const differenceCents = sourceCents - calculatedCents;
    const formatCents = (cents) => {
      const absolute = cents < 0n ? -cents : cents;
      const digits = absolute.toString().padStart(3, '0');
      return `${cents < 0n ? '-' : ''}${digits.slice(0, -2)}.${digits.slice(-2)}`;
    };
    result.calculatedTotal = formatCents(calculatedCents);
    result.totalDifference = formatCents(differenceCents);
    if (differenceCents !== 0n) {
      result.warnings = [
        ...(result.warnings || []).filter(
          (warning) => !warning.includes('centavo') && !warning.includes('Confira o total do PDF'),
        ),
        `Divergência informativa: PDF ${formatCents(sourceCents).replace('.', ',')}; quantidade x unitário ${result.calculatedTotal.replace('.', ',')}; diferença ${result.totalDifference.replace('.', ',')}.`,
      ];
      result.confidence = 'low';
    }
  }
  return result;
}

// Positioning survives PDF extraction. Header anchors identify fields even when
// a price is followed by unrelated numeric columns.
function columnsFor(row) {
  const columns = [];
  const usedBlocks = new Set();
  for (let index = 0; index < row.length;) {
    let match;
    for (let length = Math.min(4, row.length - index); length > 0; length--) {
      // Do not join independent headings such as "Referência" and "Produto".
      if (
        row
          .slice(index + 1, index + length)
          .some(
            (word, offset) =>
              word.block !== row[index + offset].block && word.x - row[index + offset].end > 10,
          )
      )
        continue;
      const text = row
        .slice(index, index + length)
        .map((cell) => cell.text)
        .join(' ');
      const normalized = normalizeHeader(text);
      const name =
        normalized === 'PRODUTO' &&
        row.slice(index + length).some((word) => normalizeHeader(word.text) === 'DESCRICAO')
          ? 'supplierCode'
          : headerNames.find(([, pattern]) => pattern.test(normalized))?.[0];
      if (name) {
        match = { name, length, x: row[index].x, end: row[index + length - 1].end };
        break;
      }
    }
    if (match) {
      columns.push(match);
      for (const word of row.slice(index, index + match.length)) usedBlocks.add(word.block);
      index += match.length;
    } else index++;
  }
  if (columns.some(({ name }) => name === 'subtotal')) {
    for (const column of columns) {
      if (column.name === 'lineTotal') column.name = 'ignored';
      else if (column.name === 'subtotal') {
        column.name = 'lineTotal';
        column.isSubtotal = true;
      }
    }
  }
  const grossTotal = columns.find((column) => column.name === 'grossTotal');
  const grossPrice = columns.find((column) => column.name === 'grossPrice');
  if (grossTotal && !columns.some((column) => column.name === 'lineTotal')) {
    grossTotal.name = 'lineTotal';
    grossTotal.includesTaxes = true;
  }
  if (grossPrice && !columns.some((column) => column.name === 'unitPrice')) {
    grossPrice.name = 'unitPrice';
  } else if (grossPrice && !grossTotal?.includesTaxes) {
    grossPrice.name = 'ignored';
  }
  const complete = ['description', 'quantity', 'unitPrice', 'lineTotal'].every(
    (name) => columns.filter((column) => column.name === name).length === 1,
  );
  if (!complete) return null;
  // An independently positioned heading can delimit an extra column even
  // when its supplier-specific label is unknown.
  for (const word of row) {
    if (usedBlocks.has(word.block)) continue;
    usedBlocks.add(word.block);
    columns.push({ name: 'ignored', x: word.x });
  }
  return columns.sort((first, second) => first.x - second.x);
}

function wordsInHeader(cells) {
  return cells.flatMap((cell, block) => {
    const glyph = (cell.end - cell.x) / cell.text.length;
    return [...cell.text.matchAll(/\S+/g)].map((word) => ({
      text: word[0],
      block,
      x: cell.x + word.index * glyph,
      end: cell.x + (word.index + word[0].length) * glyph,
    }));
  });
}

function rowFields(cells, columns) {
  const groups = new Map();
  // Some PDFs center the description heading across a wide column.
  if (
    columns[0]?.name === 'supplierCode' &&
    columns[1]?.name === 'description' &&
    columns[1].x - columns[0].x > 120 &&
    cells[1]?.x < columns[1].x &&
    /^\d+$/.test(cells[0].text) &&
    /\p{L}/u.test(cells[1].text)
  ) {
    columns = columns.map((c, i) => (i === 1 ? { ...c, x: cells[1].x } : c));
  }
  for (const cell of cells) {
    // A value may be left- or right-aligned against the heading. The start
    // of the next heading bounds the cell; its preceding gutter is shared.
    const x = /^(?:R\$\s*)?\d[\d.,]*$/i.test(cell.text) ? (cell.x + cell.end) / 2 : cell.x;
    const column = columns.find(
      (_, index) =>
        index === columns.length - 1 ||
        x < columns[index + 1].x - Math.min(12, (columns[index + 1].x - columns[index].x) / 4),
    );
    if (column.name === 'ignored') continue;
    if (column.name === 'supplierCode' && /^\(\d+\)$/.test(cell.text)) continue;
    const values = groups.get(column.name) ?? [];
    values.push(cell.text);
    groups.set(column.name, values);
  }
  return Object.fromEntries(
    [...groups].map(([name, chunks]) => [
      name,
      name === 'supplierCode' && chunks.length === 2 && /^[A-Z]{1,3}$/.test(chunks[1])
        ? chunks[0]
        : chunks.join(' ').trim(),
    ]),
  );
}

export function extractPositionedBudgetLines(pages) {
  const output = [];
  let columns = null;
  for (const [pageIndex, rows] of pages.entries()) {
    // A new page must establish its own geometry, including repeated headers.
    columns = null;
    let pending = null;
    let previous = null;
    for (const [index, cells] of rows.entries()) {
      const rawText = cells.map((cell) => cell.text).join(' ');
      const header = columnsFor(wordsInHeader(cells));
      if (header) {
        previous = null;
        columns = header;
        pending = null;
        continue;
      }
      if (!columns) continue;
      if (endOfItems.test(rawText)) {
        columns = null;
        pending = null;
        continue;
      }
      if (pageMetadata.test(rawText)) {
        previous = null;
        pending = null;
        continue;
      }
      // Do not bridge a layout break to footer text in the description column.
      // Older positioned fixtures without vertical metrics keep their original grouping.
      const prior = rows[index - 1]?.[0];
      if (prior && prior.y - cells[0].y > 2.1 * Math.max(prior.height, cells[0].height)) {
        previous = null;
        pending = null;
      }
      const fields = rowFields(cells, columns);
      const hasAmounts = Boolean(
        fields.quantity || fields.unitPrice || fields.grossPrice || fields.lineTotal,
      );
      // A wrapped description can start just above the numeric baseline.
      // Look ahead before treating that text as a continuation of the previous item.
      if (!hasAmounts && fields.description && Object.keys(fields).length === 1 && !pending) {
        const next = rows[index + 1];
        const gap = cells[0].y - next?.[0]?.y;
        if (gap > 0 && gap <= cells[0].height * 1.2 && /\p{L}/u.test(fields.description)) {
          const anchor = rowFields(next, columns);
          if (
            !anchor.description &&
            anchor.quantity &&
            anchor.lineTotal &&
            (anchor.unitPrice || anchor.grossPrice) &&
            (!columns.some((c) => c.name === 'supplierCode') ||
              codeValue.test(anchor.supplierCode || ''))
          ) {
            pending = { fields, rawText };
            previous = null;
            continue;
          }
        }
      }
      if (!hasAmounts && !fields.supplierCode && fields.description && (previous || pending)) {
        const target = pending?.fields ?? previous;
        target.description += ' ' + fields.description;
        const source = pending ?? previous;
        if (previous) previous.sourceTextBeforeContinuation ??= source.rawText;
        source.rawText += '\n' + rawText;
        continue;
      }
      previous = null;
      if (
        !hasAmounts &&
        codeValue.test(fields.supplierCode || '') &&
        /\p{L}/u.test(fields.description || '')
      ) {
        pending = { fields, rawText };
        continue;
      }
      if (hasAmounts && pending && (!fields.supplierCode || !pending.fields.supplierCode)) {
        fields.supplierCode ??= pending.fields.supplierCode;
        fields.description = [pending.fields.description, fields.description]
          .filter(Boolean)
          .join(' ');
      }
      const text =
        pending &&
        (!pending.fields.supplierCode || fields.supplierCode === pending.fields.supplierCode)
          ? pending.rawText + '\n' + rawText
          : rawText;
      pending = null;
      if (!hasAmounts || !/\p{L}/u.test(fields.description || '')) continue;
      if (
        columns.some((column) => column.name === 'supplierCode') &&
        !codeValue.test(fields.supplierCode || '')
      )
        continue;
      const item = checkedLine(fields, text, pageIndex + 1);
      if (columns.some((column) => column.isSubtotal)) item.totalKind = 'subtotal';
      previous = item;
      output.push(item);
    }
  }
  return output;
}
