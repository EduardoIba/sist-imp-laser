import { Button } from '@/components/ui/button.jsx';
import { Input } from '@/components/ui/input.jsx';
import { SelectField } from '@/components/ui/select-field.jsx';
import { SonnerAlert } from '@/components/ui/sonner-alert.jsx';
import Sidebar from '@/features/navigation/Sidebar.jsx';
import { canRoleAccessScreen, SCREEN } from '@/features/navigation/screens.js';
import { useSidebarNavigation } from '@/features/navigation/use-sidebar-navigation.js';
import BuyerReceivingAlerts from '@/features/receiving/components/BuyerReceivingAlerts.jsx';
import WorkspacePageHeader from '@/components/WorkspacePageHeader.jsx';
import React from 'react';
import { usePurchases } from '../workspace/PurchasesProvider.jsx';
import { Plus } from 'lucide-react';

const filterScreens = new Set([
  SCREEN.BUYER_DASHBOARD,
  SCREEN.BUYER_REQUESTS,
  SCREEN.BUYER_REPORTS,
]);

export default function PurchaseLayout({ title, beforeFilters, children }) {
  const { screen, setActiveScreen, navigateTo, role } = useSidebarNavigation();
  const receivingReports = canRoleAccessScreen(role, SCREEN.RECEIVING_REPORTS);
  const {
    requestsView,
    boot,
    api,
    company,
    setSelectedIds,
    setOrderGroups,
    setEditing,
    setForm,
    empty,
    sessionError,
    occurrences,
    period,
    setPeriod,
    supplier,
    setSupplier,
    suppliers,
    filter,
    setFilter,
  } = usePurchases();

  if (boot.error)
    return (
      <div className="buy-shell">
        <div className="panel">
          <h1>Dados preservados</h1>
          <SonnerAlert message={boot.error} />
          <Button className="primary" onClick={() => location.reload()}>
            Tentar novamente
          </Button>
        </div>
      </div>
    );

  return (
    <div className="buy-shell">
      <div className="app">
        <Sidebar />
        <main className="buy-main 2xl:mx-0! w-full!">
          <WorkspacePageHeader
            module="COMPRAS"
            title={title}
            description="Controle de solicitações e compras por fornecedor, vendedor e cliente."
          >
            {screen !== SCREEN.BUYER_NEW_REQUEST && (
              <div className="buy-header-controls">
                <Button
                  className="primary"
                  onClick={() => {
                    setSelectedIds([]);
                    setOrderGroups(null);
                    setEditing(null);
                    setForm(empty());
                    setActiveScreen(SCREEN.BUYER_NEW_REQUEST);
                  }}
                >
                  <div className="flex gap-2 items-center text-sm font-semibold">
                    <Plus />
                    Nova solicitação
                  </div>
                </Button>
              </div>
            )}
          </WorkspacePageHeader>
          {api && company && (
            <BuyerReceivingAlerts
              api={api}
              reportsLabel={
                receivingReports ? 'Ver relatórios de conferência' : 'Ver relatórios de compras'
              }
              onOpenReports={() =>
                navigateTo(receivingReports ? SCREEN.RECEIVING_REPORTS : SCREEN.BUYER_REPORTS)
              }
            />
          )}
          {beforeFilters}
          {sessionError && <SonnerAlert message={sessionError} />}
          {filterScreens.has(screen) &&
            !(screen === SCREEN.BUYER_REQUESTS && requestsView === 'purchases') && (
              <div className="filters">
                <label>
                  Período
                  <SelectField value={period} onChange={(event) => setPeriod(event.target.value)}>
                    <option value="hoje">Hoje</option>
                    <option value="mes">Este mês</option>
                    <option value="todos">Todo o histórico</option>
                    {period === 'personalizado' && (
                      <option value="personalizado">Período personalizado</option>
                    )}
                  </SelectField>
                </label>
                <label>
                  Fornecedor
                  <SelectField
                    value={supplier}
                    onChange={(event) => setSupplier(event.target.value)}
                  >
                    {['Todos', ...suppliers].map((name) => (
                      <option key={name}>{name}</option>
                    ))}
                  </SelectField>
                </label>
                <label className="grow">
                  Pesquisar
                  <Input
                    value={filter}
                    onChange={(event) => setFilter(event.target.value)}
                    placeholder="Cliente, vendedor ou produto"
                  />
                </label>
              </div>
            )}
          {children}
          {occurrences}
        </main>
      </div>
    </div>
  );
}
