import assert from 'node:assert/strict';
import test from 'node:test';
import { previewDistribution } from './receivingWorkflow.js';

test('aceita substituição para distribuição e mantém substituição pendente sem alocação', () => {
  const rows = previewDistribution(
    [
      {
        id: 'pending',
        item_number: 1,
        received: '3',
        product_id: 'expected',
        productId: 'replacement',
        substitutionDecision: 'pending',
        unit: 'UN',
      },
      {
        id: 'accepted',
        item_number: 2,
        received: '3',
        product_id: 'expected',
        productId: 'replacement',
        substitutionDecision: 'accepted',
        unit: 'UN',
      },
    ],
    [
      {
        request_id: 'request',
        batch_sequence: 1,
        created_at: '2026-11-27T10:00:00Z',
        supplier_id: 'supplier',
        product_id: 'replacement',
        pending_quantity: 5,
      },
    ],
    [{ id: 'replacement', name: 'Substituto', unit: 'UN' }],
    'supplier',
  );

  assert.deepEqual(
    rows.map((row) => [row.item_id, row.allocated_quantity]),
    [['accepted', 3]],
  );
});

test('HOM-09 vínculo original nulo exige aceite antes de consumir o saldo', () => {
  const pending = [{ request_id: 'a', supplier_id: 's', product_id: 'p', pending_quantity: 6 }];
  const products = [{ id: 'p', name: 'Toner', unit: 'UN' }];
  for (const decision of ['', 'pending', 'accepted']) {
    const item = {
      id: 'line',
      product_id: null,
      productId: 'p',
      unit: 'UN',
      received: '10',
      substitutionDecision: decision,
    };
    const rows = previewDistribution([item], pending, products, 's');
    assert.deepEqual(
      rows.map((row) => row.allocated_quantity),
      decision === 'accepted' ? [6] : [],
      decision,
    );
  }
});
