import { test } from 'node:test';
import assert from 'node:assert/strict';
import { quoteMessage, quoteLines, renderQuote } from './quoteMessage.js';

const scope = {
  batch_id: '1',
  supplier_id: 'm',
  supplier_name: 'Master',
  company_id: 'a',
  company_name: 'Empresa A',
};
const base = {
  ...scope,
  description: 'Toner 285A',
  quantity: 23,
  quoted_unit_price: '20.60',
  status: 'open',
  batch_status: 'confirmed',
};

test('Cotação Master preserva 14 origens e 74 unidades em 7 linhas automáticas', () => {
  const rows = [
    ['Toner 285A', 'Toner CE285A -', 23, '20.60'],
    ['Lâmina DB  D203', 'Lâmina DB D203 -', 5, '3.17'],
    ['Lâmina DB 1010', 'Lâmina DB 1010-', 5, '1.38'],
    ...['CB540/ Black', 'CB541/Ciano', 'CB542/ Yellow', 'CB543/ Magenta'].map((name, i) => [
      'Toner ' + name,
      'Toner ' + name + ' -',
      1,
      i ? '37.87' : '39.61',
    ]),
  ].flatMap(([a, b, quantity, quoted_unit_price]) =>
    [a, b].map((description, i) => ({
      ...base,
      description,
      quantity,
      quoted_unit_price,
      customer_name: i ? 'Teste B' : 'Teste A',
    })),
  );
  const original = structuredClone(rows);
  const lines = quoteLines(rows, scope);
  assert.equal(lines.length, 7);
  assert.deepEqual(
    lines.map((l) => l.quantity),
    [46, 10, 10, 2, 2, 2, 2],
  );
  const text = renderQuote(lines, scope);
  assert.ok(text.startsWith('Master Empresa A\n\nOlá!'));
  assert.ok(text.includes('46 un. — Toner 285A — R$ 20,60'));
  assert.doesNotMatch(text, /Teste A|Teste B/);
  assert.deepEqual(rows, original);
});

test('Preço divergente ou ausente mantém valores separados sem média', () => {
  const lines = quoteLines(
    [base, { ...base, quoted_unit_price: '20.600001' }, { ...base, quoted_unit_price: null }],
    scope,
  );
  assert.equal(lines.length, 3);

  assert.deepEqual(
    lines.map((l) => [l.quantity, l.price]),
    [
      [23, 'R$ 20,60'],
      [23, 'R$ 20,600001'],
      [23, 'A cotar'],
    ],
  );
});

test('Caixa, espaços, saldo parcial e reservas. Ignora bloqueios, linhas compradas e outros escopos', () => {
  const rows = [
    { ...base, purchased_quantity: 10, reservations: [{ quantity: 5, purchased_quantity: 1 }] },
    { ...base, description: '  TONER    285a ', quoted_unit_price: '20,600000' },
    ...[
      { unavailable: 'Sem estoque' },
      { purchased_quantity: 23 },
      { company_id: 'b' },
      { supplier_id: 'x' },
      { batch_id: '2' },
      { status: 'cancelled' },
      { batch_status: 'open' },
    ].map((patch) => ({ ...base, ...patch })),
  ];
  assert.deepEqual(
    quoteLines(rows, scope).map((l) => l.quantity),
    [32],
  );
  assert.equal(quoteMessage(rows, { ...scope, company_id: null }), '');
  assert.ok(
    quoteMessage(rows, { ...scope, company_name: '' }).startsWith(
      'Master Empresa não identificada',
    ),
  );
  assert.equal(quoteMessage([rows[2]], scope), '');
});
test('Identidades, códigos e unidades incompatíveis permanecem separados', () => {
  const lines = quoteLines(
    [
      base,
      { ...base, description: 'Cartucho compatível 285A' },
      { ...base, unit: 'CX' },
      { ...base, supplier_code: 'CD' },
      { ...base, product_id: 'other' },
    ],
    scope,
  );
  assert.equal(lines.length, 5);
  assert.ok(lines.every((l) => l.quantity === 23));
});

test('Sem referência, preços não são presumidos. Códigos conflitantes ficam separados', () => {
  const lines = quoteLines(
    [
      { ...base, quoted_unit_price: null },
      { ...base, quoted_unit_price: null },
    ],
    scope,
  );
  assert.equal(lines.length, 2);
  const different = quoteLines(
    ['TN217 BK', 'CB217 BK', 'TN217 CY', 'TN217 BK 2K', 'TN217XL BK'].map((description) => ({
      ...base,
      description,
    })),
    scope,
  );
  assert.equal(different.length, 5);
});

test('Grafias conhecidas variam sem perder especificações', () => {
  for (const variants of [
    ['Toner TN-217 BK', 'toner TN 217 preto', 'Toner-TN217-Black'],
    ['Lâmina DB D203', 'lamina-DB-D203 -'],
    ['Tinta 544 CY 70 ml', 'tinta 544 ciano 70ML'],
    ['Toner CB542/ YL', 'Toner CB542 / Yellow'],
  ]) {
    const lines = quoteLines(
      variants.map((description) => ({ ...base, description })),
      scope,
    );
    assert.equal(lines.length, 1, variants.join(' / '));
    assert.equal(lines[0].quantity, 23 * variants.length);
  }
});
test('Dúvida sobre referência, modelo, capacidade, cor ou rendimento mantém linhas separadas', () => {
  const names = [
    'Toner 2612',
    'Toner Q2612-A',
    'Toner CE285X',
    'Toner 285X',
    'Toner 285A',
    'Toner CE285A XL',
    'Toner 285A 2K',
    'Toner 285A 3K',
    'Tinta 544 BK 70ml',
    'Tinta 544 BK 100ml',
    'Tinta 544 CY 70ml',
    'Tinta 544 70ml',
    'TN217 BK',
    'Cilindro TN217 BK',
    'Toner Q2612A',
    'Toner Q2612B',
  ];
  assert.equal(
    quoteLines(
      names.map((description) => ({ ...base, description })),
      scope,
    ).length,
    names.length,
  );
});
