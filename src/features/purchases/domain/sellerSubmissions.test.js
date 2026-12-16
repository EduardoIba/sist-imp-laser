import assert from 'node:assert/strict';
import test from 'node:test';
import {
  assignSuggestedSupplier,
  groupSellerRequests,
  parseLegacySellerDraft,
  parseSellerItems,
  recentSellerRequests,
} from './sellerSubmissions.js';

test('atribui fornecedor sugerido à seleção ou a todos, preservando o fornecedor efetivo', () => {
  const rows = [
    { key: 'x', suggestedSupplierId: 'original', supplier_id: 'efetivo' },
    { key: 'y', suggestedSupplierId: 'original' },
  ];
  const selected = assignSuggestedSupplier(rows, 'novo', new Set(['x']));
  assert.deepEqual(selected, [{ ...rows[0], suggestedSupplierId: 'novo' }, rows[1]]);
  assert.equal(selected[1], rows[1]);
  assert.deepEqual(
    assignSuggestedSupplier(rows, 'novo').map((row) => row.suggestedSupplierId),
    ['novo', 'novo'],
  );
});

test('ordena solicitações recentes sem reordenar os produtos de cada solicitação', () => {
  const rows = [
    { id: 'old-first', submission_id: 'old', created_at: '2026-12-09' },
    { id: 'new', submission_id: 'new', created_at: '2026-12-10' },
    { id: 'old-added', submission_id: 'old', created_at: '2026-12-11' },
  ];
  const result = recentSellerRequests(rows);
  assert.deepEqual(
    result.map((group) => group.id),
    ['new', 'old'],
  );
  assert.deepEqual(
    result[1].rows.map((row) => row.id),
    ['old-first', 'old-added'],
  );
});

test('importa WhatsApp como rascunho de um cliente, mantendo valor e sugestão', () => {
  const suppliers = [{ id: 'm', legal_name: 'Master' }];
  const message = 'Master BR\nEduardo\nCliente: Oficina ABC\n02 - TONER TN750 R$ 33,40';
  assert.deepEqual(parseLegacySellerDraft(message, suppliers, 'Eduardo', ''), {
    customer: 'Oficina ABC',
    items: [{ description: 'TONER TN750', quantity: 2, unitPrice: 33.4, suggestedSupplierId: 'm' }],
  });
  assert.throws(
    () => parseLegacySellerDraft(message, suppliers, 'Eduardo', 'Outro cliente'),
    /cliente desta solicitação/,
  );
});

test('interpreta decimais e preserva códigos, deixando linhas ambíguas para revisão', () => {
  const { items, rejected } = parseSellerItems(
    '10 | Película fusora I5652 | 45,00\n2,5 | Toner TN-1060 | 52.50\nABC | inválido\n0 | sem quantidade | 1',
  );
  assert.deepEqual(
    items.map(({ quantity, description, unitPrice }) => [quantity, description, unitPrice]),
    [
      ['10', 'Película fusora I5652', '45.00'],
      ['2.5', 'Toner TN-1060', '52.50'],
    ],
  );
  assert.deepEqual(rejected, ['ABC | inválido', '0 | sem quantidade | 1']);
});

test('agrupa pelo identificador da solicitação, preservando registros legados individuais', () => {
  const requests = [
    { id: 'a', submission_id: 's', customer_name: 'Cliente' },
    { id: 'old', customer_name: 'Cliente' },
    { id: 'b', submission_id: 's', customer_name: 'Cliente' },
  ];
  assert.deepEqual(
    groupSellerRequests(requests).map((group) => group.rows.map((row) => row.id)),
    [['a', 'b'], ['old']],
  );
});

test('interpreta moeda com ou sem barras sem confundir o código com o preço', () => {
  const { items, rejected } = parseSellerItems(
    '5  toner 435  R$25,30\n2 Toner TN-1060 35,00\n1 | Rolo | R$ 8,50\n5 toner 435',
  );
  assert.deepEqual(
    items.map(({ quantity, description, unitPrice }) => [quantity, description, unitPrice]),
    [
      ['5', 'toner 435', '25.30'],
      ['2', 'Toner TN-1060', '35.00'],
      ['1', 'Rolo', '8.50'],
    ],
  );
  assert.deepEqual(rejected, ['5 toner 435']);
});
