import test from 'node:test';
import assert from 'node:assert/strict';
import React from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { createServer } from 'vite';
import { createSupabaseApi } from '../../../shared/api/supabaseApi.js';
const vite = await createServer({
  appType: 'custom',
  server: { middlewareMode: true, hmr: false },
});
const { HistoryTable } = await vite.ssrLoadModule(
  '/src/features/purchases/components/CompanyHistory.jsx',
);
test.after(() => vite.close());
const render = (rows) => renderToStaticMarkup(React.createElement(HistoryTable, { rows }));
test('HIST-03 preserva valores e origem de cada parcela', () => {
  const html = render([
    {
      id: '1',
      product: 'Cartucho',
      reference: '122XL',
      customer: 'Zé',
      supplier: 'Potencial',
      author: 'Ana',
      request: 'uuid-interno',
      request_code: 'SOL-000001',
      batch: '922',
      quantity: '7.0000',
      price: '51.000001',
      total: '357.00',
      purchased: '2026-12-17T13:02:03Z',
    },
  ]);
  for (const field of [
    'Cartucho',
    '122XL',
    'Zé',
    'Potencial',
    'Ana',
    'SOL-000001',
    '922',
    '51,000001',
    '357,00',
    '17/12/2026',
    '10:02:03',
  ])
    assert.ok(html.includes(field), field);
});
test('HIST-04 preserva recusa SQL da consulta', async (t) => {
  t.mock.method(globalThis, 'fetch', async () => new Response('{"code":"42501"}', { status: 403 }));
  await assert.rejects(
    createSupabaseApi('https://example.invalid', 'k').rpc('list_company_purchases', {}),
    { code: '42501' },
  );
});
test('HIST-05 tabela rolável inclui última parcela', () => {
  const html = render(Array.from({ length: 150 }, (_, id) => ({ id, product: 'Item' + id })));
  assert.match(html, /overflow-auto/);
  assert.match(html, /Item149/);
});

test('SOL-01 não expõe UUID mesmo sem código no servidor antigo', () => {
  const html = render([
    { id: 'linha', request: 'uuid-interno' },
    { id: 'outra', request: 'outro-uuid', request_code: 'SOL-1000000' },
  ]);
  assert.doesNotMatch(html, /uuid-interno|outro-uuid/);
  assert.match(html, /SOL-1000000/);
});
