import test from 'node:test';
import assert from 'node:assert/strict';
import React from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { createServer } from 'vite';
import { ROLE, ROLE_LABELS } from '../../shared/auth/roles.js';
import { defaultScreenForRole, navigationItemsForRole, screenForPath, SCREEN } from './screens.js';

const vite = await createServer({
  appType: 'custom',
  server: { middlewareMode: true },
});
const [{ default: Sidebar }, { SidebarNavigationContext }] = await Promise.all([
  vite.ssrLoadModule('/src/features/navigation/Sidebar.jsx'),
  vite.ssrLoadModule('/src/features/navigation/sidebar-navigation-context.jsx'),
]);
const render = (role, screen = defaultScreenForRole(role)) =>
  renderToStaticMarkup(
    React.createElement(
      SidebarNavigationContext.Provider,
      {
        value: {
          role,
          roleLabel: ROLE_LABELS[role],
          accessLabel: 'Acesso operacional',
          screen,
          items: navigationItemsForRole(role),
          onNavigate: () => {},
          canSignOut: async () => true,
          logout: async () => {},
          signOut: () => {},
          navigationDisabled: false,
        },
      },
      React.createElement(Sidebar),
    ),
  );

test('IDs de navegação são únicos e seguem padrão namespace.tela', () => {
  const ids = Object.values(SCREEN);
  assert.equal(new Set(ids).size, ids.length);
  assert.ok(ids.every((id) => /^[a-z]+\.[a-z-]+$/.test(id)));
});

test('cada perfil recebe somente destinos autorizados; administrador recebe todos', () => {
  const all = navigationItemsForRole(ROLE.ADMINISTRATOR);
  const buyer = navigationItemsForRole(ROLE.BUYER);
  const inspector = navigationItemsForRole(ROLE.INSPECTOR);
  assert.deepEqual(
    buyer,
    all.filter((item) => item.roles.includes(ROLE.BUYER)),
  );
  assert.deepEqual(
    inspector,
    all.filter((item) => item.roles.includes(ROLE.INSPECTOR)),
  );
  assert.equal(
    all.some((item) => item.id === SCREEN.ADMIN_COMPANIES),
    true,
  );
  assert.equal(
    all.some((item) => item.id === SCREEN.RECEIVING_CATALOG),
    true,
  );
  assert.equal(
    inspector.some((item) => item.id === SCREEN.RECEIVING_CATALOG),
    false,
  );
  assert.deepEqual(
    navigationItemsForRole(ROLE.SELLER).map((item) => item.id),
    [SCREEN.SELLER_NEW_REQUEST, SCREEN.SELLER_REQUESTS],
  );
});

test('Sidebar deriva role, tela ativa e opções do contexto sem props', () => {
  const markup = render(ROLE.ADMINISTRATOR);
  assert.match(markup, /Visão geral/);
  const activePanel = markup.match(
    /<div[^>]*role="region"[^>]*aria-hidden="false"[^>]*>(.*?)<\/section>/s,
  )?.[1];
  assert.match(activePanel, /Visão geral/);
  assert.doesNotMatch(activePanel, /Painel de conferência|Empresas e acessos/);
  assert.match(markup, /Administrador/);
  assert.equal((markup.match(/aria-current="page"/g) || []).length, 1);
  assert.match(markup, /aria-current="page"[^>]*>Visão geral<\/button>/);
});

test('VEN-01 A rota direta abre somente seu setor e relaciona o painel ao botão', () => {
  for (const [url, group, label] of [
    ['/empresas-e-acessos', 'Administração', 'Empresas e acessos'],
    ['/lotes-de-compra', 'Compras', 'Lotes de compra'],
    ['/vendas/nova-solicitacao', 'Vendas', 'Nova solicitação'],
    ['/minhas-solicitacoes', 'Vendas', 'Histórico'],
    ['/historico', 'Conferência', 'Histórico'],
  ]) {
    const markup = render(ROLE.ADMINISTRATOR, screenForPath(url));
    assert.equal((markup.match(/aria-expanded="true"/g) || []).length, 1);
    assert.equal((markup.match(/aria-expanded="false"/g) || []).length, 3);
    const trigger = markup.match(/<button[^>]*aria-expanded="true"[^>]*>/)?.[0];
    const id = trigger?.match(/aria-controls="([^"]+)"/)?.[1];
    assert.ok(id);
    assert.ok(markup.includes(`id="${id}" role="region" aria-labelledby="${id}-trigger"`));
    assert.ok(markup.includes(`data-current-sector="true">${group}`));
    assert.match(markup, new RegExp(`aria-current="page"[^>]*>${label}</button>`));
    assert.match(markup, /Vendas/);
    assert.doesNotMatch(markup, /overflow-x-auto/);
  }
});

test('Perfis operacionais mantêm suas opções sem controles Master', () => {
  for (const role of [ROLE.SELLER, ROLE.BUYER, ROLE.INSPECTOR]) {
    const markup = render(role);
    for (const item of navigationItemsForRole(role)) assert.ok(markup.includes(item.label));
    assert.doesNotMatch(markup, /aria-expanded|Empresas e acessos|Configurações|Cadastro fiscal/);
  }
});

test('Sidebar mobile mantém rolagem horizontal e exibe saída da conta', () => {
  const markup = render(ROLE.INSPECTOR);
  assert.match(markup, /max-\[700px\]:overflow-x-auto/);
  assert.match(markup, /Sair<\/button>/);
});

test('botão Sair aparece para todas as roles', () => {
  for (const role of Object.values(ROLE)) {
    assert.match(render(role), /Sair<\/button>/, `role ${role} tem botão Sair`);
  }
});

test.after(async () => vite.close());
