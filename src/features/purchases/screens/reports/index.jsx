import PurchaseReports from '@/features/purchases/components/PurchaseReports.jsx';
import BuyerReceivingReports from '@/features/receiving/components/BuyerReceivingReports.jsx';
import PurchaseLayout from '../../layout/PurchaseLayout.jsx';
import { usePurchases } from '../../workspace/PurchasesProvider.jsx';
import React from 'react';

export default function ReportsScreen() {
  const {
    reportSeller,
    filteredRows,
    db,
    period,
    supplier,
    filter,
    reportDates,
    setReportDates,
    setPeriod,
    edit,
    api,
    company,
  } = usePurchases();
  return (
    <PurchaseLayout
      title="Relatórios"
      beforeFilters={api && company && <BuyerReceivingReports api={api} company={company} />}
    >
      <PurchaseReports
        initialSeller={reportSeller}
        pendingRows={filteredRows.filter(
          (row) => row.status === 'Pendente' || row.status === 'Parcial',
        )}
        rows={db.requests}
        period={period}
        supplier={supplier}
        search={filter}
        savedDates={reportDates}
        onDatesChange={setReportDates}
        onCustomPeriod={() => setPeriod('personalizado')}
        edit={edit}
      />
    </PurchaseLayout>
  );
}
