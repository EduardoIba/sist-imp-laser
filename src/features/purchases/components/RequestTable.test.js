import test from 'node:test';
import assert from 'node:assert/strict';
import React from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { createServer } from 'vite';

const vite = await createServer({
  appType: 'custom',
  server: { middlewareMode: true },
});
const { default: RequestTable } = await vite.ssrLoadModule(
  '/src/features/purchases/components/RequestTable.jsx',
);
const numbers = (html) =>
  [...html.matchAll(/class="rowNumber">(\d+)</g)].map((match) => Number(match[1]));
const records = [
  { id: 'id-c', sku: 'SKU-C' },
  { id: 'id-a', sku: 'SKU-A' },
  { id: 'id-b', sku: 'SKU-B' },
].map((row) => ({
  ...row,
  client: 'Cliente',
  supplier: 'Master',
  quantity: 1,
  purchasedQty: 0,
  unitCost: 0,
  status: 'Pendente',
}));

test('Numeração visual acompanha os registros filtrados e ordenados sem alterar IDs', () => {
  const before = structuredClone(records);
  const rows = records
    .filter((row) => row.sku !== 'SKU-C')
    .sort((a, b) => a.sku.localeCompare(b.sku));
  const html = renderToStaticMarkup(React.createElement(RequestTable, { rows }));
  assert.deepEqual(numbers(html), [1, 2]);
  assert.ok(html.indexOf('SKU-A') < html.indexOf('SKU-B'));
  assert.deepEqual(records, before);
  assert.deepEqual(
    rows.map((row) => row.id),
    ['id-a', 'id-b'],
  );
});
test('Numeração aceita deslocamento de página e tabela vazia não inventa linhas', () => {
  const html = renderToStaticMarkup(
    React.createElement(RequestTable, { rows: records.slice(0, 2), rowOffset: 20 }),
  );
  assert.deepEqual(numbers(html), [21, 22]);
  const empty = renderToStaticMarkup(
    React.createElement(RequestTable, { rows: [], rowOffset: 20 }),
  );
  assert.deepEqual(numbers(empty), []);
  assert.ok(empty.includes('Nenhuma solicitação encontrada'));
});

test.after(async () => vite.close());
