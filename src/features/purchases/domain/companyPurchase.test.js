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

import { submitPurchase, latestLoad } from './companyPurchase.js';
test('BUY-04 bloqueia envio em curso', async () => {
  const lock = { current: false };
  const first = submitPurchase(lock, async () => null);
  assert.equal(await submitPurchase(lock, async () => assert.fail()), undefined);
  await first;
  assert.equal(lock.current, false);
});
test('BUY-05 só confirma UUID e trata atualização separadamente', async () => {
  const result = await submitPurchase(
    {},
    async () => crypto.randomUUID(),
    async () => {
      throw Error('offline');
    },
  );
  assert.equal(result.saved, true);
  assert.equal(result.stale, true);
  assert.equal(result.message, 'Compra registrada com sucesso!');
});
test('BUY-09 distingue resposta truncada de recusa definitiva', async () => {
  assert.equal((await submitPurchase({}, async () => null)).uncertain, true);
  const result = await submitPurchase({}, async () => {
    throw Object.assign(Error('saldo'), { code: 'P0001' });
  });
  assert.equal(result.error, 'saldo');
  assert.equal(result.uncertain, false);
});
test('BUY-05 descarta recarga antiga', async () => {
  const load = latestLoad();
  const first = load();
  const last = load();
  assert.equal(last(), true);
  assert.equal(first(), false);
});
