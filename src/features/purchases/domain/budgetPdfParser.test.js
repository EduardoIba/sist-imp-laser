import assert from 'node:assert/strict';
import test from 'node:test';
import { extractPositionedBudgetLines } from './budgetPdfParser.js';

const cells = (values) => values.map(([x, text]) => ({ x, end: x + text.length * 5, text }));

test('não inventa colunas sem cabeçalho e não toma número de rodapé por item', () => {
  assert.deepEqual(
    extractPositionedBudgetLines([
      [cells([[20, 'Fornecedor Exemplo']]), cells([[20, 'Total R$ 100,00']])],
    ]),
    [],
  );
});

test('um valor ausente não é substituído por número de coluna extra desconhecida', () => {
  const header = cells([
    [20, 'Código'],
    [85, 'Descrição'],
    [250, 'Qtd.'],
    [325, 'Unit.'],
    [400, 'Total'],
    [500, 'RODADA'],
  ]);
  const row = cells([
    [20, 'A-1'],
    [85, 'Rolo X-7'],
    [250, '5'],
    [325, '2,00'],
    [500, '123456'],
  ]);
  const [item] = extractPositionedBudgetLines([[header, row]]);
  assert.equal(item.quantity, '5');
  assert.equal(item.lineTotal, '');
  assert.match(item.warnings[0], /Total ausente/);
});
