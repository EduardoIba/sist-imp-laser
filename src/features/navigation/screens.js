import { ROLE } from '../../shared/auth/roles.js';

export const SCREEN = Object.freeze({
  BUYER_DASHBOARD: 'buyer.dashboard',
  BUYER_NEW_REQUEST: 'buyer.new-request',
  BUYER_REQUESTS: 'buyer.requests',
  BUYER_INBOX: 'buyer.inbox',
  BUYER_PENDING: 'buyer.pending',
  BUYER_LOTS: 'buyer.lots',
  BUYER_SUPPLIERS: 'buyer.suppliers',
  BUYER_QUOTES: 'buyer.quotes',
  BUYER_REPORTS: 'buyer.reports',
  BUYER_SETTINGS: 'buyer.settings',
  RECEIVING_DASHBOARD: 'receiving.dashboard',
  RECEIVING_NEW: 'receiving.new',
  RECEIVING_HISTORY: 'receiving.history',
  RECEIVING_PENDING: 'receiving.pending',
  RECEIVING_REPORTS: 'receiving.reports',
  RECEIVING_CATALOG: 'receiving.catalog',
  ADMIN_COMPANIES: 'admin.companies',
  SELLER_REQUESTS: 'seller.requests',
  SELLER_NEW_REQUEST: 'seller.new-request',
});

export const ROUTE_PATH = Object.freeze({
  HOME: '/',
  LOGIN: '/login',
  PASSWORD: '/senha',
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
});

const screenIds = new Set(Object.values(SCREEN));
export const SCREEN_BY_PATH = Object.freeze(
  Object.fromEntries(
    Object.entries(ROUTE_PATH)
      .filter(([screen]) => screenIds.has(screen))
      .map(([screen, path]) => [path, screen]),
  ),
);

export const NAVIGATION_ITEMS = Object.freeze([
  {
    id: SCREEN.SELLER_NEW_REQUEST,
    path: ROUTE_PATH[SCREEN.SELLER_NEW_REQUEST],
    label: 'Nova solicitação',
    group: 'Vendas',
    roles: [ROLE.SELLER],
  },
  {
    id: SCREEN.SELLER_REQUESTS,
    path: ROUTE_PATH[SCREEN.SELLER_REQUESTS],
    label: 'Histórico',
    group: 'Vendas',
    roles: [ROLE.SELLER],
  },
  {
    id: SCREEN.BUYER_DASHBOARD,
    path: ROUTE_PATH[SCREEN.BUYER_DASHBOARD],
    label: 'Visão geral',
    group: 'Compras',
    roles: [ROLE.BUYER],
  },
  {
    id: SCREEN.BUYER_INBOX,
    path: ROUTE_PATH[SCREEN.BUYER_INBOX],
    label: 'Solicitações recebidas',
    group: 'Compras',
    roles: [ROLE.BUYER],
  },
  {
    id: SCREEN.BUYER_LOTS,
    path: ROUTE_PATH[SCREEN.BUYER_LOTS],
    label: 'Lotes de compra',
    group: 'Compras',
    roles: [ROLE.BUYER],
  },
  {
    id: SCREEN.BUYER_PENDING,
    path: ROUTE_PATH[SCREEN.BUYER_PENDING],
    label: 'Pendências',
    group: 'Compras',
    roles: [ROLE.BUYER],
  },
  {
    id: SCREEN.BUYER_SUPPLIERS,
    path: ROUTE_PATH[SCREEN.BUYER_SUPPLIERS],
    label: 'Fornecedores',
    group: 'Compras',
    roles: [ROLE.BUYER],
  },
  {
    id: SCREEN.BUYER_NEW_REQUEST,
    path: ROUTE_PATH[SCREEN.BUYER_NEW_REQUEST],
    label: 'Nova solicitação',
    group: 'Compras',
    roles: [ROLE.BUYER],
  },
  {
    id: SCREEN.BUYER_REQUESTS,
    path: ROUTE_PATH[SCREEN.BUYER_REQUESTS],
    label: 'Registros de compras',
    group: 'Compras',
    roles: [ROLE.BUYER],
  },
  {
    id: SCREEN.BUYER_QUOTES,
    path: ROUTE_PATH[SCREEN.BUYER_QUOTES],
    label: 'Orçamentos',
    group: 'Compras',
    roles: [ROLE.BUYER],
  },
  {
    id: SCREEN.BUYER_REPORTS,
    path: ROUTE_PATH[SCREEN.BUYER_REPORTS],
    label: 'Relatórios de compras',
    group: 'Compras',
    roles: [ROLE.BUYER],
  },
  {
    id: SCREEN.BUYER_SETTINGS,
    path: ROUTE_PATH[SCREEN.BUYER_SETTINGS],
    label: 'Configurações',
    group: 'Administração',
    roles: [ROLE.ADMINISTRATOR],
  },
  {
    id: SCREEN.RECEIVING_DASHBOARD,
    path: ROUTE_PATH[SCREEN.RECEIVING_DASHBOARD],
    label: 'Painel de conferência',
    group: 'Conferência',
    roles: [ROLE.INSPECTOR],
  },
  {
    id: SCREEN.RECEIVING_NEW,
    path: ROUTE_PATH[SCREEN.RECEIVING_NEW],
    label: 'Nova conferência',
    group: 'Conferência',
    roles: [ROLE.INSPECTOR],
  },
  {
    id: SCREEN.RECEIVING_HISTORY,
    path: ROUTE_PATH[SCREEN.RECEIVING_HISTORY],
    label: 'Histórico',
    group: 'Conferência',
    roles: [ROLE.INSPECTOR],
  },
  {
    id: SCREEN.RECEIVING_PENDING,
    path: ROUTE_PATH[SCREEN.RECEIVING_PENDING],
    label: 'Pendências',
    group: 'Conferência',
    roles: [ROLE.INSPECTOR],
  },
  {
    id: SCREEN.RECEIVING_REPORTS,
    path: ROUTE_PATH[SCREEN.RECEIVING_REPORTS],
    label: 'Relatórios de conferência',
    group: 'Conferência',
    roles: [ROLE.INSPECTOR],
  },
  {
    id: SCREEN.RECEIVING_CATALOG,
    path: ROUTE_PATH[SCREEN.RECEIVING_CATALOG],
    label: 'Cadastro fiscal',
    group: 'Conferência',
    roles: [],
  },
  {
    id: SCREEN.ADMIN_COMPANIES,
    path: ROUTE_PATH[SCREEN.ADMIN_COMPANIES],
    label: 'Empresas e acessos',
    group: 'Administração',
    roles: [],
  },
]);

export const SCREEN_BY_BUYER_TAB = Object.freeze({
  Painel: SCREEN.BUYER_DASHBOARD,
  'Nova solicitação': SCREEN.BUYER_NEW_REQUEST,
  Solicitações: SCREEN.BUYER_REQUESTS,
  Orçamentos: SCREEN.BUYER_QUOTES,
  Relatórios: SCREEN.BUYER_REPORTS,
  Configurações: SCREEN.BUYER_SETTINGS,
});

export const BUYER_TAB_BY_SCREEN = Object.freeze(
  Object.fromEntries(Object.entries(SCREEN_BY_BUYER_TAB).map(([tab, screen]) => [screen, tab])),
);

export const RECEIVING_VIEW_BY_SCREEN = Object.freeze({
  [SCREEN.RECEIVING_DASHBOARD]: 'dashboard',
  [SCREEN.RECEIVING_NEW]: 'new',
  [SCREEN.RECEIVING_HISTORY]: 'history',
  [SCREEN.RECEIVING_PENDING]: 'pending',
  [SCREEN.RECEIVING_REPORTS]: 'reports',
  [SCREEN.RECEIVING_CATALOG]: 'catalog',
});

export const SCREEN_BY_RECEIVING_VIEW = Object.freeze(
  Object.fromEntries(
    Object.entries(RECEIVING_VIEW_BY_SCREEN).map(([screen, view]) => [view, screen]),
  ),
);

export function defaultScreenForRole(role) {
  if (role === ROLE.SELLER) return SCREEN.SELLER_NEW_REQUEST;
  return role === ROLE.INSPECTOR ? SCREEN.RECEIVING_NEW : SCREEN.BUYER_DASHBOARD;
}

export function navigationItemsForRole(role) {
  if (role === ROLE.ADMINISTRATOR) return NAVIGATION_ITEMS;
  return NAVIGATION_ITEMS.filter((item) => item.roles.includes(role));
}

export function navigationItemForScreen(screen) {
  return NAVIGATION_ITEMS.find((item) => item.id === screen);
}

export function screenForPath(pathname) {
  const path = pathname.length > 1 ? pathname.replace(/\/+$/, '') : pathname;
  return SCREEN_BY_PATH[path] || null;
}

export function pathForScreen(screen) {
  return ROUTE_PATH[screen] || null;
}

export function canRoleAccessScreen(role, screen) {
  if (!screenIds.has(screen)) return false;
  if (role === ROLE.ADMINISTRATOR) return true;
  return navigationItemForScreen(screen)?.roles.includes(role) || false;
}
