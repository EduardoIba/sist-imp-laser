import test from 'node:test';
import assert from 'node:assert/strict';
import {
  localCandidates,
  previewDistribution,
  physicalBalance,
} from '../../receiving/domain/receivingWorkflow.js';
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
