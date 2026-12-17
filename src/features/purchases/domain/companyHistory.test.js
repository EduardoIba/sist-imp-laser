import test from 'node:test';
import assert from 'node:assert/strict';
import { history } from './companyHistory.js';
test('HIST-01 mantém cada parcela na ordem do servidor e percorre páginas', async () => {
  const page = Array.from({ length: 100 }, (_, id) => ({
    id,
    time: '2026-12-01',
    quantity: id === 0 ? 7 : 5,
  }));
  const api = {
    rpc: async (_, args) => {
      assert.equal(args.target_company, 'A');
      return args.before_id === 99 ? [page[99], { id: 100 }] : page;
    },
  };
  const rows = await history(api, 'A', () => true);
  assert.equal(rows.length, 101);
  assert.deepEqual(
    rows.slice(0, 2).map((r) => r.quantity),
    [7, 5],
  );
});
test('HIST-02 descarta página recebida depois da troca de empresa', async () => {
  let current = true;
  assert.equal(
    await history(
      {
        rpc: async () => {
          current = false;
          return [{ id: 1 }];
        },
      },
      'A',
      () => current,
    ),
    null,
  );
});
