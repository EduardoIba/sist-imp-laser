import assert from 'node:assert/strict';
import test from 'node:test';
import React from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { createServer } from 'vite';

const vite = await createServer({
  appType: 'custom',
  server: { middlewareMode: true, hmr: false },
});
const { default: SellerRequestHistory } = await vite.ssrLoadModule(
  '/src/features/purchases/components/SellerRequestHistory.jsx',
);
test.after(() => vite.close());

const render = (props) =>
  renderToStaticMarkup(React.createElement(SellerRequestHistory, { requests: [], ...props }));

test('distingue carregamento, falha e histórico vazio', () => {
  assert.match(render({ loading: true }), /Carregando solicitações/);
  assert.match(render({ loaded: false }), /Histórico indisponível/);
  assert.match(render({ loaded: true }), /Nenhuma solicitação cadastrada/);
});

test('uma solicitação cancelada sem fornecedor mantém o estado e perde as ações de edição', () => {
  const request = {
    id: 'request',
    description: 'Produto fictício',
    customer_name: 'Cliente fictício',
    quantity: 2.5,
    status: 'cancelled',
    created_at: '2026-12-10T13:00:00Z',
  };
  const html = render({ loaded: true, requests: [request] });
  assert.match(html, /Cancelada/);
  assert.match(html, /Cliente fictício/);
  assert.match(html, /Sem fornecedor/);
  assert.match(html, /2,5/);
  assert.doesNotMatch(html.slice(html.indexOf('<details')), /Aguardando classificação|<button/);
});

test('pagina por solicitação e prioriza os registros mais recentes', () => {
  const requests = Array.from({ length: 9 }, (_, index) => ({
    id: String(index),
    customer_name: 'Cliente ' + index,
    description: 'Produto',
    quantity: 1,
    status: 'open',
    created_at: new Date(Date.UTC(2026, 11, index + 1)).toISOString(),
  }));
  const html = render({ loaded: true, requests });
  assert.match(html, /Página 1 de 2/);
  assert.match(html, /Cliente 8/);
  assert.doesNotMatch(html, /Cliente 0/);
  assert.equal((html.match(/<details/g) || []).length, 8);
});
