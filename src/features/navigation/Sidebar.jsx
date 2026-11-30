import React from 'react';
import { ArrowRight } from 'lucide-react';

const buyerItems = [
  { id: 'Painel', label: 'Painel' },
  { id: 'Nova solicitação', label: 'Nova solicitação' },
  { id: 'Solicitações', label: 'Solicitações' },
  { id: 'Relatórios', label: 'Relatórios' },
  { id: 'Configurações', label: 'Configurações' },
];
const receivingItems = [
  { id: 'dashboard', label: 'Painel' },
  { id: 'new', label: 'Nova conferência' },
  { id: 'history', label: 'Histórico' },
  { id: 'pending', label: 'Pendências' },
  { id: 'reports', label: 'Relatórios' },
];

export function sidebarOptions(module, role) {
  if (module === 'buyer' && ['comprador', 'administrador'].includes(role)) return buyerItems;
  if (module === 'receiving' && ['conferente', 'administrador'].includes(role)) {
    return role === 'administrador'
      ? [...receivingItems, { id: 'catalog', label: 'Cadastro fiscal' }]
      : receivingItems;
  }
  return [];
}

export default function Sidebar({
  items,
  active,
  onNavigate,
  moduleLabel,
  roleLabel,
  accessLabel,
  switchLabel,
  onSwitch,
  onSignOut,
  disabled = false,
}) {
  return (
    <aside className="sticky top-0 flex h-dvh w-[232px] flex-none flex-col bg-[#11213a] px-3 py-6 text-white max-[700px]:relative max-[700px]:top-auto max-[700px]:h-auto max-[700px]:w-full max-[700px]:p-3">
      <div className="flex items-center gap-2.5 px-[5px] pb-7 pt-1 max-[700px]:px-1 max-[700px]:pb-3">
        <span className="grid size-10 flex-none place-items-center rounded-[10px] bg-[#146fe5] text-[13px] font-extrabold">
          IL
        </span>
        <div>
          <strong className="block text-[13px]">IMPORT LASER</strong>
          <small className="mt-1 block text-[11px] text-[#b8c9e1]">Gestão de Compras</small>
        </div>
      </div>
      <nav
        className="grid gap-1 max-[700px]:flex max-[700px]:overflow-x-auto"
        aria-label={moduleLabel}
      >
        {items.map((item) => (
          <button
            key={item.id}
            aria-current={active === item.id ? 'page' : undefined}
            onClick={() => onNavigate(item.id)}
            disabled={disabled}
            className="w-full cursor-pointer rounded-[9px] border-0 bg-transparent px-[13px] py-3 text-left text-[13px] font-medium text-[#f5f8fe] hover:bg-[#293e5d] hover:text-white [&[aria-current]]:bg-[#293e5d] disabled:cursor-not-allowed disabled:opacity-60 max-[700px]:w-auto max-[700px]:flex-none max-[700px]:whitespace-nowrap max-[700px]:p-[10px]"
          >
            {item.label}
          </button>
        ))}
      </nav>
      <p className="mx-3 mb-4 mt-[34px] text-[10px] uppercase text-[#b4c5de] max-[700px]:hidden">
        {moduleLabel}
      </p>
      <div className="mt-auto rounded-[9px] bg-[#293e5d] p-[10px_12px] text-xs max-[700px]:mt-[10px]">
        {switchLabel && (
          <button
            className="mb-[7px] flex w-full cursor-pointer items-center justify-between gap-[7px] border-0 border-b border-b-white/15 bg-transparent pb-2 pt-[5px] text-left text-xs text-[#f1f6ff] hover:underline disabled:cursor-not-allowed disabled:opacity-60"
            onClick={onSwitch}
            disabled={disabled}
          >
            {switchLabel}
            <ArrowRight size={14} />
          </button>
        )}
        <div>
          <span>
            {roleLabel}
            <small className="mt-1 block text-[11px] text-[#b8c9e1]">{accessLabel}</small>
          </span>
          {onSignOut && (
            <button
              className="inline-flex cursor-pointer items-center gap-[7px] border-0 bg-transparent px-0 py-[5px] text-xs text-[#f1f6ff] hover:underline disabled:cursor-not-allowed disabled:opacity-60"
              onClick={onSignOut}
              disabled={disabled}
            >
              Sair
            </button>
          )}
        </div>
      </div>
    </aside>
  );
}
