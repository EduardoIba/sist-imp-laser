import React from 'react';
import { SCREEN_BY_RECEIVING_VIEW } from '@/features/navigation/screens.js';
import { useSidebarNavigation } from '@/features/navigation/use-sidebar-navigation.js';
import WorkspacePageHeader from '@/components/WorkspacePageHeader.jsx';
import Allocations from './components/Allocations.jsx';
import IssuesList from './components/IssuesList.jsx';
import NotesTable from './components/NotesTable.jsx';
import PendingRequestsTable from './components/PendingRequestsTable.jsx';
import ReportExportMenu from './components/ReportExportMenu.jsx';
import ReportFilters from './components/ReportFilters.jsx';
import ReportMetrics from './components/ReportMetrics.jsx';
import ReportTabs from './components/ReportTabs.jsx';
import { useReceivingReports } from './use-receiving-reports.js';

const cardClassName =
  'min-w-0 rounded-[14px] bg-white p-[22px] px-6 max-[1100px]:p-[18px] max-[640px]:p-[14px]';

export default function ReceivingReports({
  screen,
  movements,
  recordReceipt,
  notes,
  pending,
  alerts,
  suppliers,
  open,
  resolve,
  busy,
  readOnly = false,
  canResolve = true,
  companySelector,
}) {
  const report = useReceivingReports({ screen, notes, pending, alerts, movements });
  const { filters, navigateTo } = useSidebarNavigation();
  function openIndicator(tab) {
    const target = tab === 'completed' ? 'history' : tab === 'allocations' ? 'reports' : 'pending';
    if (target === screen) {
      report.setTab(tab);
      return;
    }
    // The destination restores these company-scoped filters when its route mounts.
    filters.set(`receiving.${target}.tab`, tab);
    for (const key of ['period', 'supplier', 'term']) {
      filters.set(`receiving.${target}.${key}`, report[key]);
    }
    navigateTo(SCREEN_BY_RECEIVING_VIEW[target]);
  }
  const sectionTitle = {
    active: 'Divergências ativas',
    excess: 'Excesso físico',
    allocations: 'Alocações',
    pending: 'Solicitações pendentes por prioridade',
    issues: 'Divergências de conferência',
    completed: 'Conferências concluídas',
    all: 'Notas fiscais',
  }[report.tab];

  return (
    <div className="mt-0.5!">
      <WorkspacePageHeader
        module="CONFERÊNCIA"
        title={report.heading}
        description="Consulte conferências, divergências e solicitações por prioridade."
      >
        <div className="flex flex-wrap items-end justify-end gap-x-4 gap-y-2 max-[1050px]:justify-start max-[700px]:w-full max-[700px]:justify-start">
          {companySelector}
          <ReportExportMenu
            exportOpen={report.exportOpen}
            setExportOpen={report.setExportOpen}
            download={report.download}
          />
        </div>
      </WorkspacePageHeader>

      {movements === null && (
        <p role="alert">
          Histórico de alocações e baixas indisponível. Atualize a página para tentar novamente.
        </p>
      )}
      {!readOnly && (
        <ReportTabs
          screen={screen}
          tab={report.issues ? 'issues' : report.tab}
          setTab={report.setTab}
        />
      )}
      <ReportFilters
        period={report.period}
        setPeriod={report.setPeriod}
        supplier={report.supplier}
        setSupplier={report.setSupplier}
        suppliers={suppliers}
        term={report.term}
        setTerm={report.setTerm}
        tab={report.tab}
      />
      <ReportMetrics
        filteredPending={report.filteredPending}
        filteredAlerts={report.filteredAlerts}
        completed={report.completed}
        go={!readOnly && movements ? openIndicator : undefined}
        quantityTotals={report.quantityTotals}
        pendingDemand={report.pendingDemand}
        excessQuantity={report.excessQuantity}
      />

      <section className={`${cardClassName} print:break-inside-avoid`}>
        <h2 className="mb-[14px] text-[17px] tracking-[-0.015em] font-semibold!">{sectionTitle}</h2>
        {report.tab === 'allocations' ? (
          <Allocations report={report} open={open} />
        ) : report.tab === 'pending' ? (
          <PendingRequestsTable
            rows={report.filteredPending}
            movements={movements}
            notes={report.notesById}
            record={recordReceipt}
            busy={busy}
          />
        ) : report.issues ? (
          <IssuesList
            rows={report.visibleAlerts}
            notesById={report.notesById}
            resolve={resolve}
            busy={busy}
            canResolve={canResolve}
          />
        ) : (
          <NotesTable notes={report.filteredNotes} open={open} busy={busy} readOnly={readOnly} />
        )}
      </section>
    </div>
  );
}
