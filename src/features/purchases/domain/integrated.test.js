import { compareBudget, suggestSplit } from './budgetComparison.js';
import { extractPositionedBudgetLines } from './budgetPdfParser.js';
import { quoteMessage } from './quoteMessage.js';
import test from 'node:test';
import assert from 'node:assert/strict';
import {
  localCandidates,
  previewDistribution,
  physicalBalance,
} from '../../receiving/domain/receivingWorkflow.js';

const scoped = { batch_id: 'b', company_id: 'c', supplier_id: 's' };
const requested = [4, 110, 50].map((quantity, i) => ({
  ...scoped,
  id: String(i),
  quantity,
  description: 'Tinta 544 BK',
}));
const item = {
  id: 'line',
  supplier_product_code: '12761',
  description: 'TINTA X-FULL OFFICE COMPATIVEL C/ L504/544 CORANTE BLACK 70ML - CC',
  unit: 'UN',
  product_id: null,
  productId: '',
  received: '10',
  localRequests: ['A', 'B'],
};
const row = (request_id, pending_quantity, batch_sequence = 1) => ({
  supplier_id: 's',
  request_id,
  pending_quantity,
  product_name: 'Tinta 544 BK',
  batch_sequence,
});
test('INT-07 divergências de preço e quantidade no segundo cliente do rateio', () => {
  const rows = [
    { ...requested[0], quoted_unit_price: 5 },
    { ...requested[1], quoted_unit_price: 7 },
  ];
  const items = [
    {
      description: 'Tinta 544 BK',
      unit_price: 5,
      quantity: 110,
      decision: 'accepted',
      matched_request_id: '0',
      splits: suggestSplit(110, rows),
    },
  ];
  const [line] = compareBudget({ ...scoped, items }, rows).lines;
  assert.equal(line.priceDifference, true);
  assert.equal(line.commercialDifference, true);
  assert.deepEqual(
    line.splits.map((p) => p.priceDifference),
    [false, true],
  );
});
test('INT-01 INT-06 capacidade fracionária e família divergente impedem sugestões', () => {
  const fiscal = { ...item, description: 'Tinta T974220 CY 735.2ML' };
  const rows = ['Tinta T974220 CY 2ML', 'Cilindro T974220 CY', 'Tinta T974220 CY 735,2ML'].map(
    (product_name, i) => ({ ...row(i, 1), product_name }),
  );
  assert.deepEqual(
    localCandidates(fiscal, rows, 's').map((r) => r.request_id),
    [2],
  );
});
test('INT-05 outro lote e outra empresa não participam', () => {
  assert.deepEqual(
    compareBudget(scoped, [
      ...requested,
      { ...requested[0], batch_id: 'x' },
      { ...requested[1], company_id: 'y' },
    ]).demand,
    requested,
  );
});
test('INT-06 sugere 4+106, preserva saldo individual depois de ajuste', () => {
  const splits = suggestSplit(110, requested);
  assert.deepEqual(
    splits.map((r) => r.quantity),
    [4, 106, 0],
  );
  const result = compareBudget(
    {
      ...scoped,
      items: [
        {
          decision: 'accepted',
          quantity: 110,
          matched_request_id: '0',
          splits: splits.slice(0, 2),
        },
      ],
    },
    requested,
  );
  assert.deepEqual(
    result.missing.map((r) => r.quoted),
    [106, 0],
  );
});
test('INT-07 cabeçalho centralizado e rodapé sem item fantasma', () => {
  const cells = (row) =>
    row.map((text, i) => ({
      text,
      x: [39, 235, 499, 539, 576, 648][i],
      end: [70, 330, 510, 552, 600, 670][i],
    }));
  const data = cells(['12761', 'Tinta 544 Black', '110', 'UN', '1,234567', '135,80']);
  data[1].x = 86;
  const rows = extractPositionedBudgetLines([
    [
      cells(['Código', 'Descrição do produto', 'Qtd', 'UN', 'Vlr unit', 'Vlr total']),
      data,
      cells(['8 itens', '352 unidades', '352', '', '', '4407,16']),
    ],
  ]);
  assert.equal(rows.length, 1);
  assert.equal(rows[0].description, 'Tinta 544 Black');
  assert.equal(Number(rows[0].unitPrice), 1.234567);
});
const demand = [row('B', 4, 2), row('A', 6)];
test('INT-01 candidatos locais exigem confirmação, unidade e compatibilidade', () => {
  const others = ['Tinta 544 CY', 'Tinta 544 BK 100ML', 'Tinta 664 BK'].map((name) => ({
    ...row(name, 5),
    product_name: name,
  }));
  assert.deepEqual(
    localCandidates(item, [...demand, ...others, { ...row('x', 1), supplier_id: 'z' }], 's').map(
      (x) => x.request_id,
    ),
    ['B', 'A'],
  );
  assert.deepEqual(localCandidates({ ...item, unit: 'CX' }, demand, 's'), []);
  assert.deepEqual(previewDistribution([{ ...item, localRequests: [] }], demand, [], 's'), []);
});
test('INT-02 físico limitado a compras por lote, sem reutilizar saldo', () => {
  for (const [received, expected] of [
    ['10', [6, 4]],
    ['8', [6, 2]],
    ['11', [6, 4]],
    ['', []],
  ]) {
    const result = previewDistribution([{ ...item, received }], demand, [], 's');
    assert.deepEqual(
      result.map((r) => r.allocated_quantity),
      expected,
    );
  }
  assert.equal(previewDistribution([item, item], demand, [], 's').length, 2);
});
test('INT-03 saldo sem vínculo é separado do físico pendente', () => {
  assert.equal(physicalBalance({ ...item, received: '' }, []), null);
  assert.equal(physicalBalance(item, []), 10);
  assert.equal(physicalBalance(item, previewDistribution([item], demand, [], 's')), 0);
});
test('INT-02 cenário 361338 distribui 122 de 352, C 117, A 5', () => {
  const received = [3, 3, 3, 3, 110, 10, 110, 110];
  const purchases = [],
    lines = received.map((qty, i) => {
      const model = ['T974120', 'T974220', 'T974320', 'T974420', '544', '544', '544', '544'][i];
      const color = ['BK', 'CY', 'MG', 'YL'][i % 4];
      const name = 'Tinta ' + model + ' ' + color;
      if (i < 5)
        for (const [customer, n] of [
          ['C', [2, 1, 2, 2, 110][i]],
          ['A', [1, 2, 1, 1, 0][i]],
        ])
          if (n) purchases.push({ ...row(customer + i, n), customer, product_name: name });
      const line = { ...item, id: i, description: name, received: String(qty) };
      return {
        ...line,
        localRequests: localCandidates(line, purchases, 's').map((r) => r.request_id),
      };
    });
  const result = previewDistribution(lines, purchases, [], 's');
  assert.deepEqual(
    ['C', 'A'].map((c) =>
      result.filter((r) => r.customer === c).reduce((s, r) => s + r.allocated_quantity, 0),
    ),
    [117, 5],
  );
  assert.equal(
    lines.reduce((s, r) => s + physicalBalance(r, result), 0),
    230,
  );
});

test('LOT-01 LOT-02 INT-12 mensagem consolida saldo por escopo, características e preço', () => {
  const base = {
    ...scoped,
    status: 'open',
    batch_status: 'confirmed',
    customer_name: 'Privado',
    quantity: 5,
    description: 'Tinta 544 BK',
    quoted_unit_price: 2.123456,
  };
  const rows = [
    { ...base, purchased_quantity: 2 },
    { ...base, description: 'Tinta 544 Black' },
    { ...base, description: 'Tinta 544 CY' },
    { ...base, description: 'Tinta 544 BK 70ml' },
    { ...base, quoted_unit_price: 5 },
    { ...base, batch_id: 'other' },
    { ...base, company_id: 'other' },
    { ...base, supplier_id: 'other' },
    { ...base, status: 'cancelled' },
  ];
  const before = structuredClone(rows);
  const text = quoteMessage(rows, scoped);
  assert.doesNotMatch(text, /Privado/);
  assert.match(text, /08 un. — Tinta 544 BK — R\$ 2,123456/);
  assert.match(text, /05 un. — Tinta 544 BK — R\$ 5,00/);
  assert.equal(text.split('\n').filter((line) => line.includes(' un. — ')).length, 4);
  assert.match(
    quoteMessage([{ ...base, quoted_unit_price: null }], scoped),
    /05 un. — Tinta 544 BK — A cotar/,
  );
  assert.deepEqual(rows, before);
});

test('INT-01 código igual ao modelo não encobre outro modelo na descrição', () => {
  assert.deepEqual(
    localCandidates(
      { ...item, supplier_product_code: '544', description: 'Tinta 664 BK' },
      demand,
      's',
    ),
    [],
  );
});
