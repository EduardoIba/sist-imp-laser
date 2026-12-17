import test from 'node:test';
import assert from 'node:assert/strict';
import { validatePurchase } from './companyPurchase.js';
test('BUY-01 rejeita quantidade sem unidades inteiras disponíveis', () => {
  for (const q of ['', '0', '-1', '2.5', '1e1', '5.00000000000000001', '13'])
    assert.match(validatePurchase(q, '1', 12).error, /quantidade|saldo/i);
});
test('BUY-02 preço positivo com até seis casas', () => {
  for (const price of ['', '0', '-1', 'Infinity', 'NaN', '1e2', '2,0000001', '1000000000000'])
    assert.match(validatePurchase('1', price, 12).error, /valor/i);
  assert.equal(validatePurchase('5', '51,000001', 5).price, '51.000001');
});
test('BUY-03 calcula total decimal exato para o modal', () => {
  assert.equal(validatePurchase('7', '51', 7).total, '357.00');
  assert.equal(validatePurchase('3', '0,335', 3).total, '1.01');
});
