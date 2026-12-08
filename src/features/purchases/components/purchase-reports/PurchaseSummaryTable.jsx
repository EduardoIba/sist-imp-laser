import React from 'react';
import { SelectField } from '@/components/ui/select-field.jsx';
import ReportSection from './ReportSection.jsx';
import ReportTable from './ReportTable.jsx';
import {
  bodyCellClassName,
  currency,
  emptyCellClassName,
  headingCellClassName,
  totalHeadingCellClassName,
} from './report-constants.js';

export default function PurchaseSummaryTable({ groupBy, setGroupBy, summaries, report }) {
  const groupHeading =
    groupBy === 'client' ? 'Cliente' : groupBy === 'seller' ? 'Vendedor' : 'Fornecedor';
  return (
    <ReportSection title="Resumo das compras">
      <label className="mb-4 block max-w-[280px] text-xs font-semibold text-[#53647c]">
        Somar compras por
        <SelectField
          aria-label="Agrupar compras por"
          className="mt-1.5 w-full"
          value={groupBy}
          onChange={(event) => setGroupBy(event.target.value)}
        >
          <option value="client">Cliente</option>
          <option value="seller">Vendedor</option>
          <option value="supplier">Fornecedor</option>
        </SelectField>
      </label>
      <ReportTable>
        <thead>
          <tr>
            {[groupHeading, 'Registros de compra', 'Unidades compradas', 'Total comprado'].map(
              (title) => (
                <th key={title} className={headingCellClassName}>
                  {title}
                </th>
              ),
            )}
          </tr>
        </thead>
        <tbody>
          {summaries.length ? (
            summaries.map((group) => (
              <tr key={group.name}>
                <td className={bodyCellClassName}>{group.name}</td>
                <td className={bodyCellClassName}>{group.items}</td>
                <td className={bodyCellClassName}>{group.units}</td>
                <td className={bodyCellClassName}>{currency(group.total)}</td>
              </tr>
            ))
          ) : (
            <tr>
              <td className={emptyCellClassName} colSpan="4">
                Sem compras para os filtros selecionados.
              </td>
            </tr>
          )}
        </tbody>
        <tfoot>
          <tr>
            <th className={totalHeadingCellClassName}>Total geral</th>
            <th className={totalHeadingCellClassName}>{report.purchases.length}</th>
            <th className={totalHeadingCellClassName}>{report.units}</th>
            <th className={totalHeadingCellClassName}>{currency(report.total)}</th>
          </tr>
        </tfoot>
      </ReportTable>
    </ReportSection>
  );
}
