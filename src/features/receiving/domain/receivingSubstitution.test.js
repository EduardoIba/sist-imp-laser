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
