import test from 'node:test';
import assert from 'node:assert/strict';
import { ROLE } from '../../shared/auth/roles.js';
import {
  canRoleAccessScreen,
  defaultScreenForRole,
  NAVIGATION_ITEMS,
  pathForScreen,
  ROUTE_PATH,
  SCREEN,
  screenForPath,
} from './screens.js';

test('cada tela tem caminho estável, único e reversível', () => {
  const expected = {
    [SCREEN.BUYER_DASHBOARD]: '/painel-compras',
    [SCREEN.BUYER_NEW_REQUEST]: '/nova-solicitacao',
    [SCREEN.BUYER_REQUESTS]: '/solicitacoes',
    [SCREEN.BUYER_INBOX]: '/solicitacoes-recebidas',
    [SCREEN.BUYER_PENDING]: '/pendencias-compras',
    [SCREEN.BUYER_LOTS]: '/lotes-de-compra',
    [SCREEN.BUYER_SUPPLIERS]: '/fornecedores',
    [SCREEN.BUYER_QUOTES]: '/orcamentos',
    [SCREEN.BUYER_REPORTS]: '/relatorios-compras',
    [SCREEN.BUYER_SETTINGS]: '/configuracoes',
    [SCREEN.RECEIVING_DASHBOARD]: '/painel-conferencia',
    [SCREEN.RECEIVING_NEW]: '/nova-conferencia',
    [SCREEN.RECEIVING_HISTORY]: '/historico',
    [SCREEN.RECEIVING_PENDING]: '/pendencias',
    [SCREEN.RECEIVING_REPORTS]: '/relatorios-conferencia',
    [SCREEN.RECEIVING_CATALOG]: '/cadastro-fiscal',
    [SCREEN.ADMIN_COMPANIES]: '/empresas-e-acessos',
    [SCREEN.SELLER_REQUESTS]: '/minhas-solicitacoes',
    [SCREEN.SELLER_NEW_REQUEST]: '/vendas/nova-solicitacao',
  };

  assert.deepEqual(
    Object.fromEntries(Object.values(SCREEN).map((screen) => [screen, pathForScreen(screen)])),
    expected,
  );
  assert.equal(new Set(Object.values(expected)).size, Object.values(SCREEN).length);
  for (const [screen, path] of Object.entries(expected)) assert.equal(screenForPath(path), screen);
  assert.equal(screenForPath('/solicitacoes/'), SCREEN.BUYER_REQUESTS);
  assert.equal(screenForPath('/unknown'), null);
  assert.equal(ROUTE_PATH.LOGIN, '/login');
  assert.equal(ROUTE_PATH.HOME, '/');
  assert.ok(NAVIGATION_ITEMS.every((item) => item.path === pathForScreen(item.id)));
});

test('acesso às rotas preserva permissões e destinos padrão dos perfis', () => {
  assert.equal(canRoleAccessScreen(ROLE.BUYER, SCREEN.BUYER_REQUESTS), true);
  assert.equal(canRoleAccessScreen(ROLE.BUYER, SCREEN.BUYER_SETTINGS), false);
  assert.equal(canRoleAccessScreen(ROLE.ADMINISTRATOR, SCREEN.BUYER_SETTINGS), true);
  assert.equal(canRoleAccessScreen(ROLE.BUYER, SCREEN.RECEIVING_NEW), false);
  assert.equal(canRoleAccessScreen(ROLE.INSPECTOR, SCREEN.RECEIVING_NEW), true);
  assert.equal(canRoleAccessScreen(ROLE.INSPECTOR, SCREEN.ADMIN_COMPANIES), false);
  assert.equal(canRoleAccessScreen(ROLE.ADMINISTRATOR, SCREEN.BUYER_QUOTES), true);
  assert.equal(canRoleAccessScreen(ROLE.ADMINISTRATOR, SCREEN.ADMIN_COMPANIES), true);
  assert.equal(canRoleAccessScreen(ROLE.ADMINISTRATOR, SCREEN.SELLER_REQUESTS), true);
  assert.equal(canRoleAccessScreen(ROLE.SELLER, SCREEN.SELLER_REQUESTS), true);
  assert.equal(canRoleAccessScreen(ROLE.SELLER, SCREEN.BUYER_REQUESTS), false);
  assert.equal(canRoleAccessScreen(ROLE.BUYER, 'missing.screen'), false);

  assert.equal(defaultScreenForRole(ROLE.BUYER), SCREEN.BUYER_DASHBOARD);
  assert.equal(defaultScreenForRole(ROLE.ADMINISTRATOR), SCREEN.BUYER_DASHBOARD);
  assert.equal(defaultScreenForRole(ROLE.INSPECTOR), SCREEN.RECEIVING_NEW);
  assert.equal(defaultScreenForRole(ROLE.SELLER), SCREEN.SELLER_NEW_REQUEST);
});

test('VEN-02 acesso a Vendas permanece exclusivo do vendedor e Master', () => {
  for (const role of [ROLE.BUYER, ROLE.INSPECTOR, ROLE.SELLER, ROLE.ADMINISTRATOR]) {
    for (const screen of [SCREEN.SELLER_NEW_REQUEST, SCREEN.SELLER_REQUESTS])
      assert.equal(
        canRoleAccessScreen(role, screen),
        [ROLE.SELLER, ROLE.ADMINISTRATOR].includes(role),
      );
  }
});
