import { ROLE } from './roles.js';

export const HOMOLOGATION_URL = 'https://fqippqnarynmtxwbkurx.supabase.co';

export const HOMOLOGATION_ACCOUNTS = Object.freeze([
  { sector: 'master', label: 'Master', role: ROLE.ADMINISTRATOR, username: 'eduardo' },
  { sector: 'vendas', label: 'Vendas', role: ROLE.SELLER, username: 'eduardo.vendas' },
  { sector: 'compras', label: 'Compras', role: ROLE.BUYER, username: 'eduardo.compras' },
  {
    sector: 'conferencia',
    label: 'Conferência',
    role: ROLE.INSPECTOR,
    username: 'eduardo.conferencia',
  },
]);

export function isHomologationProject(url) {
  return url?.replace(/\/$/, '') === HOMOLOGATION_URL;
}

export function isHomologationMasterUsername(username) {
  if (typeof username !== 'string') return false;
  const normalized = username.trim().toLowerCase();
  return HOMOLOGATION_ACCOUNTS.some(
    (account) => account.role === ROLE.ADMINISTRATOR && account.username === normalized,
  );
}
