import test from 'node:test';
import assert from 'node:assert/strict';
import React from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { createServer } from 'vite';
import { ROLE, ROLE_LABELS } from '../../shared/auth/roles.js';
import { navigationItemsForRole, SCREEN } from './screens.js';

const vite = await createServer({
  appType: 'custom',
  server: { middlewareMode: true },
});
const [{ default: Sidebar }, { SidebarNavigationContext }] = await Promise.all([
  vite.ssrLoadModule('/src/features/navigation/Sidebar.jsx'),
  vite.ssrLoadModule('/src/features/navigation/sidebar-navigation-context.jsx'),
]);
const render = (role) =>
  renderToStaticMarkup(
    React.createElement(
      SidebarNavigationContext.Provider,
      {
        value: {
          role,
          roleLabel: ROLE_LABELS[role],
          accessLabel: 'Acesso operacional',
          screen: SCREEN.BUYER_DASHBOARD,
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
  assert.match(markup, /Painel de conferência/);
  assert.match(markup, /Empresas e acessos/);
  assert.match(markup, /Administrador/);
  assert.equal((markup.match(/aria-current="page"/g) || []).length, 1);
  assert.match(markup, /aria-current="page"[^>]*>Visão geral<\/button>/);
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
