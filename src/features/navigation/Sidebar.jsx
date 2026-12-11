import { Button } from '@/components/ui/button.jsx';
import { cn } from 'cn';
import React, { useId, useState } from 'react';
import { ChevronDown, LogOut } from 'lucide-react';
import { ROLE } from '../../shared/auth/roles.js';
import { useSidebarNavigation } from './use-sidebar-navigation.js';

export default function Sidebar({ className }) {
  const { role, items, screen, onNavigate, roleLabel, accessLabel, signOut, navigationDisabled } =
    useSidebarNavigation();
  const master = role === ROLE.ADMINISTRATOR;
  const groups = [...new Set(items.map((item) => item.group))];
  const activeGroup = items.find((item) => item.id === screen)?.group ?? null;
  const panelId = useId();
  const [selection, setSelection] = useState({ screen, group: activeGroup });
  if (selection.screen !== screen) setSelection({ screen, group: activeGroup });
  const openGroup = selection.screen === screen ? selection.group : activeGroup;

  function renderItems(group) {
    return items
      .filter((item) => item.group === group)
      .map((item) => (
        <Button
          key={item.id}
          type="button"
          aria-current={screen === item.id ? 'page' : undefined}
          data-active={screen === item.id}
          onClick={() => onNavigate(item.id)}
          disabled={navigationDisabled}
          variant="sidebar"
        >
          {item.label}
        </Button>
      ));
  }

  return (
    <aside
      className={cn(
        'il-sidebar sticky top-0 w-max flex h-dvh flex-col self-start bg-[#11213a] px-3 py-6 text-white max-[700px]:relative max-[700px]:top-auto max-[700px]:w-full max-[700px]:basis-auto max-[700px]:p-3',
        master && 'il-sidebar--master',
        className,
      )}
    >
      <div className="flex items-center gap-2.5 px-1.25 pt-1 pb-7 max-[700px]:px-1 max-[700px]:pt-1 max-[700px]:pb-3">
        <div>
          <strong className="block text-lg">IMPORT LASER</strong>
          <small className="mt-1 block text-[11px] text-[#b8c9e1]">Gestão de Compras</small>
        </div>
      </div>
      <nav
        className={
          master
            ? 'il-sidebar-accordion'
            : 'w-full flex flex-col gap-6! overflow-visible max-[700px]:flex max-[700px]:overflow-x-auto max-[700px]:overflow-y-hidden'
        }
        aria-label="Navegação principal"
      >
        {master
          ? ['Administração', ...groups.filter((group) => group !== 'Administração')].map(
              (group, index) => {
                const expanded = openGroup === group;
                const id = `${panelId}-${index}`;
                return (
                  <section key={group}>
                    <h2>
                      <Button
                        type="button"
                        variant="sidebar"
                        className="il-sidebar-sector"
                        id={`${id}-trigger`}
                        aria-expanded={expanded}
                        aria-controls={id}
                        data-current-sector={activeGroup === group}
                        onClick={() => setSelection({ screen, group: expanded ? null : group })}
                      >
                        {group}
                        <ChevronDown aria-hidden="true" />
                      </Button>
                    </h2>
                    <div id={id} role="region" aria-labelledby={`${id}-trigger`} hidden={!expanded}>
                      {expanded && (
                        <div className="il-sidebar-sector-items">{renderItems(group)}</div>
                      )}
                    </div>
                  </section>
                );
              },
            )
          : groups.map((group) => (
              <section key={group} className="grid w-full content-start gap-1 max-[700px]:contents">
                <h2 className="mb-1 px-3 text-[10px] font-semibold text-[#b4c5de] uppercase max-[700px]:hidden">
                  {group}
                </h2>
                {renderItems(group)}
              </section>
            ))}
      </nav>
      <div className="mt-auto rounded-[9px] bg-[#293e5d] px-3 py-2.5 text-xs max-[700px]:mt-2.5">
        <div className="flex items-center justify-between gap-2">
          <span className="font-semibold">
            {roleLabel}
            <small className="mt-1 block text-[11px] text-[#b8c9e1]">{accessLabel}</small>
          </span>
          <Button
            variant="ghost"
            className="h-auto min-h-0 gap-1.5 px-0 py-1 text-xs text-[#f1f6ff] hover:bg-transparent hover:text-white hover:underline focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-[3px] focus-visible:outline-[#7db2ff]"
            onClick={signOut}
            disabled={navigationDisabled}
          >
            <LogOut size={14} />
            Sair
          </Button>
        </div>
      </div>
    </aside>
  );
}
