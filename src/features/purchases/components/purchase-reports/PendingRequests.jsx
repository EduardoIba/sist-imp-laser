import React from 'react';
import { isPurchased } from '../../domain/purchases.js';
import Table from '../RequestTable.jsx';
import ReportSection from './ReportSection.jsx';

export default function PendingRequests({ rows, client, seller, dates, edit }) {
  const filteredRows = rows.filter((row) => {
    const date = isPurchased(row) ? row.purchaseDate : row.date;
    return (
      (!client || row.client === client) &&
      (!seller || row.seller === seller) &&
      (!dates.from || date >= dates.from) &&
      (!dates.to || date <= dates.to)
    );
  });

  return (
    <ReportSection className="flex flex-1 flex-col">
      <p className="mb-2 text-xs text-[#7c899c] sm:hidden">
        Deslize a tabela na horizontal para ver todas as colunas.
      </p>
      <Table fillHeight rows={filteredRows} edit={edit} />
    </ReportSection>
  );
}
