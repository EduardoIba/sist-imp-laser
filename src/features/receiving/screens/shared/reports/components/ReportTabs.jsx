import React from 'react';
import { Button } from '@/components/ui/button.jsx';

const tabs = [
  ['allocations', 'Alocações'],
  ['completed', 'Concluídas'],
  ['issues', 'Divergências'],
  ['pending', 'Pendências'],
  ['all', 'Histórico geral'],
];

export default function ReportTabs({ screen, tab, setTab }) {
  if (screen === 'history')
    return tab === 'completed' ? (
      <Button variant="outline" onClick={() => setTab('all')} className="mb-4 print:hidden">
        Mostrar todas as notas
      </Button>
    ) : null;
  const visibleTabs =
    screen === 'pending' ? tabs.filter(([key]) => key === 'pending' || key === 'issues') : tabs;
  const requestStyleTabs = screen === 'pending' || screen === 'reports';

  return (
    <nav
      className={
        requestStyleTabs
          ? 'mb-5 flex flex-wrap gap-1.5 border-b border-[#e6ebf2] pb-3 print:hidden'
          : 'mb-[18px] flex flex-wrap gap-[7px] overflow-visible print:hidden'
      }
      aria-label="Tipos de relatório"
      role={requestStyleTabs ? 'tablist' : undefined}
    >
      {visibleTabs.map(([key, label]) => (
        <Button
          key={key}
          type="button"
          variant={requestStyleTabs ? 'outline' : 'default'}
          role={requestStyleTabs ? 'tab' : undefined}
          className={
            requestStyleTabs
              ? `rounded-lg border px-[14px] py-2.5 text-[13px] text-[#53647c] focus-visible:ring-2 focus-visible:ring-[#176fe0]/30 ${tab === key ? 'border-[#176fe0] bg-[#eef4ff] font-semibold text-[#176fe0] hover:border-[#176fe0] hover:bg-[#e2edff] hover:text-[#176fe0]' : 'border-[#d8e0eb] bg-white hover:border-[#aab8cb] hover:bg-[#f8fafc] hover:text-[#34445b]'}`
              : `min-w-[108px] rounded-lg border-0 px-[13px] py-2.5 text-left text-xs text-[#172640] max-[640px]:min-w-0 ${tab === key ? 'bg-[#e7effe] font-bold text-[#075fcf]' : 'bg-white'}`
          }
          aria-selected={requestStyleTabs ? tab === key : undefined}
          aria-pressed={requestStyleTabs ? undefined : tab === key}
          onClick={() => setTab(key)}
        >
          {label}
        </Button>
      ))}
    </nav>
  );
}
