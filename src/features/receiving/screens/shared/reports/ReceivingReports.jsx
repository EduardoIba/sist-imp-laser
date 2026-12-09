import React from 'react';
import WorkspacePageHeader from '@/components/WorkspacePageHeader.jsx';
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
  const report = useReceivingReports({ screen, notes, pending, alerts });
  const sectionTitle = {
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

      <ReportTabs screen={screen} tab={report.tab} setTab={report.setTab} />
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
        filteredNotes={report.filteredNotes}
        quantityTotals={report.quantityTotals}
        pendingDemand={report.pendingDemand}
        excessQuantity={report.excessQuantity}
      />

      <section className={`${cardClassName} print:break-inside-avoid`}>
        <h2 className="mb-[14px] text-[17px] tracking-[-0.015em] font-semibold!">{sectionTitle}</h2>
        {report.tab === 'pending' ? (
          <PendingRequestsTable rows={report.filteredPending} />
        ) : report.tab === 'issues' ? (
          <IssuesList
            rows={report.filteredAlerts}
            notesById={report.notesById}
            resolve={resolve}
            busy={busy}
            canResolve={canResolve}
          />
        ) : (
          <NotesTable
            notes={report.filteredNotes}
            open={open}
            busy={busy}
            readOnly={readOnly}
          />
        )}
      </section>
    </div>
  );
}
