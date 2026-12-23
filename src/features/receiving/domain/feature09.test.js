import { localCandidates } from './receivingWorkflow.js';
import test from 'node:test';
import assert from 'node:assert/strict';
import { groupExceptions, associate, physicalValid, inspectPlan } from './inspectionPlan.js';
const line = {
  id: 'x',
  item_number: 1,
  unit: 'UN',
  description: 'Tinta X-Full L504/544 Black 70ML',
  supplier_product_code: '12761',
  product_id: null,
  productId: '',
  received: '',
  invoiced_quantity: 3,
  company_id: 'a',
};
const row = (id, n) => ({
  request_id: id,
  customer_name: 'Cliente ' + id,
  batch_sequence: id,
  product_name: 'Tinta 544 BK',
  supplier_id: 's',
  company_id: 'a',
  pending_quantity: n,
});
const purchases = [row(2, 1), row(1, 2)];
const plan = (received, p = purchases, invoice = 3) =>
  inspectPlan([associate({ ...line, received, invoiced_quantity: invoice }, p, 's')], p, [], 's');
const quantities = (result) => result.rows.map((r) => r.allocated_quantity);
test('F09-01 previsão com dois clientes', () => {
  const result = plan('');
  assert.equal(result.estimate, true);
  assert.deepEqual(quantities(result), [2, 1]);
  assert.deepEqual(result.issues, []);
});
test('F09-02 nunca escolher modelos ou cores conflitantes', () => {
  for (const name of ['Tinta 664 BK', 'Tinta 544 CY', 'Cilindro 544 BK', 'Tinta 544 BK 80ML'])
    assert.deepEqual(quantities(plan('3', [{ ...row(1, 3), product_name: name }])), []);
});
test('F09-03 dois lotes preservam prioridade', () => {
  const result = plan('4', [row(2, 3), row(1, 2)], 5);
  assert.deepEqual(quantities(result), [2, 2]);
  assert.equal(result.issues.find((i) => i.type === 'waiting').quantity, 1);
});
test('F09-04 escopo e saldo', () =>
  assert.deepEqual(
    quantities(
      plan('3', [{ ...row(1, 2), company_id: 'b' }, { ...row(2, 2), supplier_id: 'z' }, row(3, 0)]),
    ),
    [],
  ));
test('F09-05 falta física e saldo a receber', () => {
  const result = plan('1', [row(1, 3)]);
  assert.deepEqual(quantities(result), [1]);
  assert.deepEqual(
    result.issues.map((i) => [i.type, i.quantity]),
    [
      ['shortage', 2],
      ['waiting', 2],
    ],
  );
});
test('F09-06 faturamento parcial', () =>
  assert.deepEqual(
    plan('1', [row(1, 3)], 1).issues.map((i) => [i.type, i.quantity]),
    [['waiting', 2]],
  ));
test('F09-07 excedente limitado ao faturado mesmo com cinco compradas', () => {
  for (const n of [3, 5]) {
    const result = plan('4', [row(1, n)]);
    assert.deepEqual(quantities(result), [3]);
    assert.equal(result.issues.find((i) => i.type === 'excess').quantity, 1);
    assert.equal(result.issues.find((i) => i.type === 'unassigned').quantity, 1);
    if (n === 5) assert.equal(result.issues.find((i) => i.type === 'waiting').quantity, 2);
  }
});
test('F09-08 sem destino', () => assert.equal(plan('3', [row(1, 2)]).issues[0].quantity, 1));
test('F09-09 sem compra', () => assert.ok(plan('3', []).issues.some((i) => i.type === 'unknown')));
test('F09-10 quantidade por unidade', () => {
  for (const n of ['', '3.1', '-1', 'NaN', 'Infinity', '1e2'])
    assert.equal(physicalValid(n, 'UN'), false);
  for (const n of ['0', '3']) assert.ok(physicalValid(n, 'UN'));
  assert.ok(physicalValid('3.1', 'KG'));
});
test('F09-20 duas linhas compartilham um saldo', () => {
  const lines = [line, { ...line, id: 'y', item_number: 2 }].map((x) =>
    associate({ ...x, received: '2', invoiced_quantity: 2 }, purchases, 's'),
  );
  const result = inspectPlan(lines, purchases, [], 's');
  assert.deepEqual(
    result.rows.map((r) => [r.item_id, r.allocated_quantity]),
    [
      ['x', 2],
      ['y', 1],
    ],
  );
});

test('F09-02 cores, tonalidades e termos desconhecidos não autorizam rateio', () => {
  for (const [first, second] of [
    ['Verde', 'Laranja'],
    ['Light Magenta', 'Magenta'],
    ['Branco', 'Cinza'],
    ['Turquesa', 'Ocre'],
    ['LC', 'CY'],
  ]) {
    const candidates = [{ ...row(1, 2), product_name: 'Tinta 544 ' + second }];
    const item = associate(
      { ...line, description: 'Tinta 544 ' + first, received: '2', invoiced_quantity: 2 },
      candidates,
      's',
    );
    assert.deepEqual(item.localRequests, []);
    const result = inspectPlan([item], candidates, [], 's');
    assert.deepEqual(result.rows, []);
    assert.ok(result.issues.some((i) => ['unknown', 'ambiguous'].includes(i.type)));
  }
  assert.deepEqual(
    associate(
      { ...line, description: 'Tinta 544 Verde' },
      [{ ...row(1, 2), product_name: 'Tinta 544 Green' }],
      's',
    ).localRequests,
    [1],
  );
});

test('END-01 mantém duas linhas iguais e reúne todos os motivos e resoluções', () => {
  const items = [
    { ...line, received: '4' },
    { ...line, id: 'y', received: '3' },
  ];
  const result = inspectPlan(items, [], [], 's');
  const groups = groupExceptions(
    items,
    result.issues,
    [
      {
        invoice_item_id: 'x',
        occurrence_type: 'unknown_product',
        status: 'resolved',
        resolution_notes: 'Conferido',
      },
      { item_id: 'x', type: 'excess' },
    ],
    result.rows,
  );
  assert.equal(groups.length, 2);
  assert.equal(groups[0].difference, 1);
  assert.equal(groups[0].item.supplier_product_code, '12761');
  assert.deepEqual(
    groups[0].reasons.map((r) => r.type),
    ['excess', 'unknown', 'unassigned'],
  );
  assert.equal(groups[0].reasons[1].records[0].resolution_notes, 'Conferido');
  assert.equal(groupExceptions([], [], [{ id: 'old', description: 'Legado' }], []).length, 1);
});
test('LOT-15 LOT-11 lote 5: grafia TN, cor, capacidade, família e revisão 2612', () => {
  const pending = ['tn217 bk', 'toner tn 217 bk', '2612', 'toner 2612'].map((product_name, i) => ({
    product_name,
    request_id: String(i),
    supplier_id: 's',
    pending_quantity: [5, 2, 1, 1][i],
  }));
  const note = (description) => ({
    description,
    unit: 'UN',
    invoiced_quantity: 7,
    received: '',
    id: 'item',
  });
  for (const model of ['TN217', 'TN 217', 'TN-217']) {
    const item = associate(
      note('PTC-TONER COMPATIVEL BROTHER ' + model + ' BK DER 4'),
      pending,
      's',
    );
    assert.deepEqual(item.localRequests, ['0', '1']);
    assert.equal(
      inspectPlan([item], pending, [], 's').rows.reduce((n, r) => n + r.allocated_quantity, 0),
      7,
    );
  }
  for (const text of [
    'CILINDRO PARA TONER TN-217 BK',
    'CHIP TN-217 BK',
    'TN-217 BK 2K',
    'TONER TN-217 BK 2000 PÁGINAS',
    'TN217 / TN218 BK',
    'TN218 BK',
    'TN217 CY',
    'CILINDRO TN217 BK',
    'TINTA TN217 BK',
    'TN217 BK 100ML',
    'TONER TN217XL BK',
    'TN217 BK PLUS',
    'TN217 BK 10G',
  ]) {
    assert.deepEqual(associate(note(text), pending, 's').localRequests, [], text);
  }
  assert.deepEqual(
    associate(
      note('PTC-TONER COMPATIVEL HP CB542/CE322/212 Y DER 4'),
      [{ ...pending[0], product_name: 'CB542 YL' }],
      's',
    ).localRequests,
    ['0'],
  );
  const hp = associate(note('PTC-TONER COMPATIVEL HP Q2612-A DER 4'), pending, 's');
  assert.equal(hp.ambiguous, true);
  assert.deepEqual(hp.localRequests, []);
  assert.equal(localCandidates(hp, pending, 's').length, 2);
  assert.deepEqual(localCandidates(note('Q2612-X'), pending, 's'), []);
});
