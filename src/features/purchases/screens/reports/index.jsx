import PurchaseReports from '@/features/purchases/components/PurchaseReports.jsx';
import PurchaseLayout from '../../layout/PurchaseLayout.jsx';
import { usePurchases } from '../../workspace/PurchasesProvider.jsx';
import React from 'react';

export default function ReportsScreen() {
  const {
    reportSeller,
    setReportSeller,
    filteredRows,
    db,
    period,
    supplier,
    filter,
    reportDates,
    setReportDates,
    setPeriod,
    edit,
  } = usePurchases();
  return (
    <PurchaseLayout title="Relatórios">
      <PurchaseReports
        seller={reportSeller}
        setSeller={setReportSeller}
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
