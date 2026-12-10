import assert from 'node:assert/strict';
import test from 'node:test';
import { groupSellerRequests, parseSellerItems } from './sellerSubmissions.js';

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
