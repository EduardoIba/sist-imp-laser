import assert from 'node:assert/strict';
import test from 'node:test';
import React from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { createServer } from 'vite';

const vite = await createServer({
  appType: 'custom',
  server: { middlewareMode: true, hmr: false },
});
const { default: BudgetConfirmation } = await vite.ssrLoadModule(
  '/src/features/purchases/components/BudgetConfirmation.jsx',
);
test.after(() => vite.close());

const request = {
  id: 'win',
  description: 'Tinta 544 Yellow',
  customer_name: 'WIN PRINT',
  quantity: 336,
  quoted_unit_price: 2.9,
};
const candidate = {
  description: 'Tinta Epson 504/544 Yellow',
  supplierCode: '226040072',
  quantity: '336',
  unitPrice: '2.78',
  lineTotal: '934.42',
};
const render = (extra) =>
  renderToStaticMarkup(
    React.createElement(BudgetConfirmation, {
      candidate: { ...candidate, ...extra },
      requests: [request],
    }),
  );

test('pré-preenche a revisão e confirma a linha com os valores extraídos', () => {
  const html = render({ suggestedRequest: request });
  assert.match(html, /226040072/);
  assert.match(html, /value="Tinta Epson 504\/544 Yellow"/);
  assert.match(html, /Preço informado por Vendas/);
  assert.match(html, /<button(?![^>]* disabled="")[^>]*>Confirmar<\/button>/);
  assert.doesNotMatch(html, /Justificativa obrigatória|Manter pendente|Salvar correção/);
});

test('bloqueia o envio com vínculo ambíguo ou descrição vazia', () => {
  const review = render({ ambiguous: true, baseUnitPrice: '2.65', ipiRate: '3.25' });
  assert.match(review, /Selecione a solicitação manualmente/);
  assert.match(review, /Unitário base/);
  assert.match(review, /IPI 3,25%/);
  for (const extra of [{ ambiguous: true }, { suggestedRequest: request, description: '   ' }])
    assert.match(render(extra), /<button[^>]*disabled=""[^>]*>Confirmar<\/button>/);
});

test('identifica os clientes das alternativas e exige revisão para possível duplicação', () => {
  const html = render({
    ambiguous: true,
    alternatives: [request, { ...request, id: 'other', customer_name: 'Segundo cliente' }],
    possibleDuplicate: true,
  });
  assert.match(html, /WIN PRINT/);
  assert.match(html, /Segundo cliente/);
  assert.match(html, /linha adicional/);
  assert.match(html, /<button[^>]*disabled=""[^>]*>Confirmar<\/button>/);
});
