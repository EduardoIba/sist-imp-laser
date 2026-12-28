import assert from 'node:assert/strict';
import test from 'node:test';
import { extractBudgetPdf } from './extractBudgetPdf.js';

function tablePdf(rows) {
  const stream = rows
    .flatMap((row, index) =>
      row.map(
        ([x, text, dy = 0]) =>
          `BT /F1 9 Tf 1 0 0 1 ${x} ${740 - index * 17 + dy} Tm (${text.replace(/[()\\]/g, '\\$&')}) Tj ET`,
      ),
    )
    .join('\n');
  const objects = [
    '<< /Type /Catalog /Pages 2 0 R >>',
    '<< /Type /Pages /Kids [3 0 R] /Count 1 >>',
    '<< /Type /Page /Parent 2 0 R /MediaBox [0 0 650 792] /Resources << /Font << /F1 4 0 R >> >> /Contents 5 0 R >>',
    '<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica /Encoding /WinAnsiEncoding >>',
    `<< /Length ${Buffer.byteLength(stream, 'latin1')} >>\nstream\n${stream}\nendstream`,
  ];
  let pdf = '%PDF-1.4\n';
  const offsets = objects.map((object, index) => {
    const offset = Buffer.byteLength(pdf, 'latin1');
    pdf += `${index + 1} 0 obj\n${object}\nendobj\n`;
    return offset;
  });
  const start = Buffer.byteLength(pdf, 'latin1');
  pdf +=
    'xref\n0 6\n0000000000 65535 f \n' +
    offsets.map((offset) => String(offset).padStart(10, '0') + ' 00000 n \n').join('') +
    `trailer\n<< /Size 6 /Root 1 0 R >>\nstartxref\n${start}\n%%EOF`;
  return new Blob([Buffer.from(pdf, 'latin1')], { type: 'application/pdf' });
}

test('lê as colunas de um PDF com pedido, NCM e imposto sem usar os três últimos números', async () => {
  const pdf = tablePdf([
    [[28, 'Orçamento 80903']],
    [
      [24, 'Produto'],
      [90, 'Descrição do Produto'],
      [240, 'NCM'],
      [300, 'Qtd.Ped.'],
      [365, 'Vlr. Unit.'],
      [455, 'Sub-Total'],
      [520, 'Pedido'],
      [580, 'ICMS'],
      [610, 'Total Final'],
    ],
    [
      [24, 'A-11'],
      [65, 'HT'],
      [90, 'Tinta Epson 504/544 Yellow'],
      [240, '84439933'],
      [300, '336,00'],
      [365, '2,78'],
      [455, '934,42'],
      [520, '38013'],
      [580, '1'],
      [610, '1100,45'],
    ],
    [
      [24, 'Subtotal'],
      [455, '934,42'],
    ],
    [
      [24, 'P-45'],
      [90, 'Rodapé'],
      [300, '80'],
      [365, '1,00'],
      [455, '80,00'],
    ],
  ]);
  const [item, ...rest] = await extractBudgetPdf(pdf);
  assert.equal(rest.length, 0);
  assert.deepEqual(
    [item.supplierCode, item.description, item.quantity, item.unitPrice, item.lineTotal],
    ['A-11', 'Tinta Epson 504/544 Yellow', '336', '2.78', '934.42'],
  );
  assert.equal(item.confidence, 'low');
  assert.match(item.warnings[0], /934,08/);
});

test('lê um segundo layout com quantidade antes da descrição e arredondamento em centavos', async () => {
  const pdf = tablePdf([
    [
      [30, 'Qtde'],
      [86, 'Produto'],
      [275, 'Ref.'],
      [350, 'Unit.'],
      [450, 'Valor Total'],
    ],
    [
      [30, '1.200,00'],
      [86, 'Refil GT52 Magenta XL'],
      [275, 'BOR-8'],
      [350, 'R$ 2,7850'],
      [450, '3.342,00'],
    ],
    [
      [30, '3,00'],
      [86, 'Toner TN-1060'],
      [275, 'TN1060'],
      [350, '0,335'],
      [450, '1,01'],
    ],
    [
      [30, '4,00'],
      [86, 'Rolo modelo 430'],
      [275, 'R430'],
      [350, '1,25'],
    ],
  ]);
  const items = await extractBudgetPdf(pdf);
  assert.deepEqual(
    items.map((line) => [line.supplierCode, line.quantity, line.unitPrice, line.lineTotal]),
    [
      ['BOR-8', '1200', '2.785', '3342'],
      ['TN1060', '3', '0.335', '1.01'],
      ['R430', '4', '1.25', ''],
    ],
  );
  assert.equal(items[1].confidence, 'high');
  assert.match(items[2].warnings[0], /Total ausente/);
});

test('preserva ICMS e descrição quebrada antes dos valores em layout com SKU', async () => {
  const pdf = tablePdf([
    [
      [20, 'SKU'],
      [100, 'Descrição'],
      [270, 'Qtd'],
      [320, 'ICMS %'],
      [400, 'Preço Unit'],
      [500, 'Total'],
    ],
    [
      [20, 'AB 456'],
      [100, 'Rolo de pressão'],
    ],
    [[100, 'modelo 4000']],
    [
      [270, '2'],
      [320, '18,00%'],
      [400, '15,10'],
      [500, '30,20'],
    ],
    [
      [20, 'Total geral'],
      [500, '30,20'],
    ],
  ]);
  const items = await extractBudgetPdf(pdf);
  assert.equal(items.length, 1);
  const [line] = items;
  assert.deepEqual(
    [line.supplierCode, line.description, line.icmsRate, line.unitPrice, line.lineTotal],
    ['AB 456', 'Rolo de pressão modelo 4000', '18', '15.1', '30.2'],
  );
});

test('PDFR-01 valores centralizados entre linhas de descrição e cabeçalho com impostos', async () => {
  const header = [
    [20, 'Referência'],
    [90, 'Produto'],
    [305, 'Qtde'],
    [350, 'UN'],
    [380, '% IPI'],
    [420, 'Vlr Unitário'],
    [497, 'Vlr Unit + Imp'],
    [570, 'Vlr Total + Imp'],
  ];
  const row = (code, name, extra) => [
    [20, code],
    [90, name, 5],
    [90, extra, -6],
    [305, '5'],
    [350, 'UN'],
    [380, '3,25'],
    [420, '20,608000'],
    [497, '21,278000'],
    [570, '106,39'],
  ];
  const lines = await extractBudgetPdf(
    tablePdf([
      header,
      row('8331', 'CART DE TONER COMPATIVEL C/ TN217/213 BLACK', '3K BYQUALY'),
      row('AB-42', 'TINTA UNIVERSAL', 'CIANO 100ML'),
      [[20, 'Total do orçamento: R$ 212,78']],
    ]),
  );
  assert.deepEqual(
    lines.map((r) => [r.supplierCode, r.description]),
    [
      ['8331', 'CART DE TONER COMPATIVEL C/ TN217/213 BLACK 3K BYQUALY'],
      ['AB-42', 'TINTA UNIVERSAL CIANO 100ML'],
    ],
  );
  for (const r of lines)
    assert.deepEqual(
      [
        r.quantity,
        r.unit,
        r.baseUnitPrice,
        r.ipiRate,
        r.unitPrice,
        r.lineTotal,
        r.totalDifference,
        r.requiresReview,
      ],
      ['5', 'UN', '20.608', '3.25', '21.278', '106.39', '0.00', true],
    );
});

test('PDFR-01 rodapé na coluna de descrição fica fora da linha comercial', async () => {
  for (const footer of [
    [90, 'Prazo de entrega: 10 dias', 0],
    [90, 'Conferir dados no recebimento', -25],
  ]) {
    const rows = await extractBudgetPdf(
      tablePdf([
        [
          [20, 'Codigo'],
          [90, 'Produto'],
          [300, 'Qtd'],
          [380, 'Vlr Unit'],
          [480, 'Total'],
        ],
        [
          [20, '111'],
          [90, 'TONER AZUL'],
          [300, '1'],
          [380, '10,00'],
          [480, '10,00'],
        ],
        [
          [20, '222'],
          [90, 'TINTA VERDE'],
          [300, '1'],
          [380, '11,00'],
          [480, '11,00'],
        ],
        [footer],
      ]),
    );
    assert.deepEqual(
      rows.map((item) => item.description),
      ['TONER AZUL', 'TINTA VERDE'],
    );
  }
});
