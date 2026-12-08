import React from 'react';
import Table from '../RequestTable.jsx';
import ReportSection from './ReportSection.jsx';

export default function PurchaseHistory({ purchases, edit }) {
  return (
    <ReportSection
      className="flex flex-1 flex-col"
      description="Somente quantidades efetivamente compradas. Pendentes, canceladas e cotações não contam como gasto."
    >
      <p className="mb-2 text-xs text-[#7c899c] sm:hidden">
        Deslize a tabela na horizontal para ver todas as colunas.
      </p>
      <Table fillHeight purchaseHistory rows={purchases} edit={edit} />
    </ReportSection>
  );
}
