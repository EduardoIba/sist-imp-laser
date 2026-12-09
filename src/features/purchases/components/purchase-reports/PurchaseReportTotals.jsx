import React from 'react';
import { currency } from './report-constants.js';

export default function PurchaseReportTotals({ report }) {
  return (
    <div className="flex flex-wrap justify-between gap-3 rounded-[10px] bg-[#eef4ff] p-4 text-[#1d477c]">
      <strong>Total efetivamente comprado: {currency(report.total)}</strong>
      <span className="text-xs shrink-0 self-center">
        {report.purchases.length} registro(s) · {report.units.toLocaleString('pt-BR')} unidade(s)
        comprada(s)
      </span>
    </div>
  );
}
