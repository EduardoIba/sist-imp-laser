import React from 'react';
import { number } from '../../../../domain/receivingWorkflow.js';
import { batchLabel } from '../../../../domain/receivingReports.js';
import Badge from './Badge.jsx';

const emptyClassName = 'p-4 py-20 text-center text-[13px] text-[#586e8d]';

export default function PendingRequestsTable({ rows }) {
  return (
    <div className="min-w-0 overflow-x-auto print:overflow-visible">
      <table className="w-full border-separate border-spacing-0 text-xs">
        <thead>
          <tr>
            {['Prioridade', 'Fornecedor', 'Cliente', 'Produto', 'Saldo', 'Status'].map(
              (label, index, columns) => (
                <th
                  key={label}
                  className={`bg-[#eef3fb] p-[11px_10px] text-left text-[10px] font-semibold uppercase text-[#586e8d] ${index === 0 ? 'rounded-l-md' : ''} ${index === columns.length - 1 ? 'rounded-r-md' : ''}`}
                >
                  {label}
                </th>
              ),
            )}
          </tr>
        </thead>
        <tbody>
          {rows.map((row) => (
            <tr key={row.request_id} className="last:[&>td]:border-b-0">
              <td className="border-b border-[#eff3fa] p-3 align-middle font-bold text-[#075fcf]">
                {batchLabel(row.batch_sequence)}
              </td>
              <td className="border-b border-[#eff3fa] p-3 align-middle">
                {row.supplier_name || '—'}
              </td>
              <td className="border-b border-[#eff3fa] p-3 align-middle">{row.customer_name}</td>
              <td className="border-b border-[#eff3fa] p-3 align-middle">{row.product_name}</td>
              <td className="border-b border-[#eff3fa] p-3 align-middle">
                <strong>{number.format(row.pending_quantity)}</strong>
              </td>
              <td className="border-b border-[#eff3fa] p-3 align-middle">
                <Badge tone="warning">Pendente</Badge>
              </td>
            </tr>
          ))}
        </tbody>
      </table>
      {!rows.length && <p className={emptyClassName}>Nenhuma solicitação pendente encontrada.</p>}
    </div>
  );
}
