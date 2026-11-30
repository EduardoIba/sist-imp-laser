import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import React from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { createServer } from 'vite';

const vite = await createServer({
  configFile: false,
  appType: 'custom',
  server: { middlewareMode: true },
});
const { default: Sidebar, sidebarOptions } = await vite.ssrLoadModule(
  '/src/features/navigation/Sidebar.jsx',
);
const render = (props) => renderToStaticMarkup(React.createElement(Sidebar, props));

test('Compras e Conferência compartilham estrutura e identidade de sidebar', () => {
  const shared = [
    'IMPORT LASER',
    'Gestão de Compras',
    'size-10',
    'max-[700px]:overflow-x-auto',
    'max-[700px]:hidden',
  ];
  const buyer = render({
    items: [{ id: 'Painel', label: 'Painel' }],
    active: 'Painel',
    moduleLabel: 'Módulo de compras',
    roleLabel: 'Comprador',
    accessLabel: 'Acesso operacional',
  });
  const receiving = render({
    items: [{ id: 'new', label: 'Nova conferência' }],
    active: 'new',
    moduleLabel: 'Módulo de conferência',
    roleLabel: 'Conferente',
    accessLabel: 'Acesso operacional',
  });
  for (const marker of shared) {
    assert.ok(buyer.includes(marker), `Compras inclui ${marker}`);
    assert.ok(receiving.includes(marker), `Conferência inclui ${marker}`);
  }
  assert.match(buyer, /Comprador/);
  assert.match(buyer, /Acesso operacional/);
});

test('opções do menu respeitam os perfis e permissões atuais', () => {
  const labels = (module, role) => sidebarOptions(module, role).map((item) => item.label);
  assert.deepEqual(labels('buyer', 'comprador'), [
    'Painel',
    'Nova solicitação',
    'Solicitações',
    'Relatórios',
    'Configurações',
  ]);
  assert.deepEqual(labels('buyer', 'administrador'), [
    'Painel',
    'Nova solicitação',
    'Solicitações',
    'Relatórios',
    'Configurações',
  ]);
  assert.deepEqual(labels('receiving', 'conferente'), [
    'Painel',
    'Nova conferência',
    'Histórico',
    'Pendências',
    'Relatórios',
  ]);
  assert.deepEqual(labels('receiving', 'administrador'), [
    'Painel',
    'Nova conferência',
    'Histórico',
    'Pendências',
    'Relatórios',
    'Cadastro fiscal',
  ]);
  assert.deepEqual(labels('buyer', 'conferente'), []);
  assert.deepEqual(labels('receiving', 'comprador'), []);
});

test('tela ativa marca apenas opção selecionada', () => {
  const markup = render({
    items: sidebarOptions('receiving', 'administrador'),
    active: 'catalog',
    moduleLabel: 'Módulo de conferência',
    roleLabel: 'Administrador',
    accessLabel: 'Acesso Master',
  });
  assert.match(markup, /Nova conferência/);
  assert.match(markup, /<button aria-current="page">Cadastro fiscal<\/button>/);
  assert.equal((markup.match(/aria-current="page"/g) || []).length, 1);
  const conferenteMarkup = render({
    items: sidebarOptions('receiving', 'conferente'),
    active: 'new',
    moduleLabel: 'Módulo de conferência',
    roleLabel: 'Conferente',
    accessLabel: 'Acesso operacional',
  });
  assert.doesNotMatch(conferenteMarkup, /Cadastro fiscal/);
});

test('cartão mantém troca de módulo e saída e segue visível no mobile', async () => {
  const markup = render({
    items: [],
    active: '',
    moduleLabel: 'Módulo de compras',
    roleLabel: 'Administrador',
    accessLabel: 'Acesso Master',
    switchLabel: 'Conferência',
    onSwitch: () => {},
    onSignOut: () => {},
  });
  assert.match(markup, /Conferência/);
  assert.match(markup, /Sair/);
  const sidebar = await readFile(new URL('./Sidebar.jsx', import.meta.url), 'utf8');
  assert.match(sidebar, /max-\[700px\]:flex max-\[700px\]:overflow-x-auto/);
  assert.match(sidebar, /max-\[700px\]:hidden/);
  const buyer = await readFile(new URL('../../app/main.jsx', import.meta.url), 'utf8');
  assert.match(buyer, /max-\[700px\]:block/);
  const receiving = await readFile(
    new URL('../receiving/components/Receiving.jsx', import.meta.url),
    'utf8',
  );
  assert.match(receiving, /max-\[700px\]:block/);
});

test.after(async () => vite.close());
