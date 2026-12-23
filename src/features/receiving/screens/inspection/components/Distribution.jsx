import { Button } from '@/components/ui/button.jsx';
import React, { useState } from 'react';
import { batchLabel } from '../../../domain/receivingReports.js';
import { number } from '../../../domain/receivingWorkflow.js';

const cardClassName =
  'min-w-0 rounded-[14px] bg-white p-[22px] px-6 max-[1100px]:p-[18px] max-[640px]:p-[14px]';

export default function Distribution({ rows, completed, estimate }) {
  const [view, setView] = useState('product');
  const field = view === 'product' ? 'product_name' : 'customer_name';
  const other = view === 'product' ? 'customer_name' : 'product_name';
  const groups = new Map();
  for (const row of rows) {
    const name = row[field];
    if (!groups.has(name)) groups.set(name, []);
    groups.get(name).push(row);
  }
  return (
    <section className={cardClassName}>
      <h2 className="mb-[14px] text-[17px] tracking-[-0.015em]">
        {completed
          ? 'Distribuição registrada'
          : estimate
            ? 'Previsão pelo faturamento · estimativa'
            : 'Distribuição sugerida'}
      </h2>
      <div
        className="flex flex-wrap gap-[7px]"
        role="group"
        aria-label="Visualização da distribuição"
      >
        <Button
          className={`rounded-lg border-0 px-2 py-[7px] text-xs text-[#172640] print:hidden ${view === 'product' ? 'bg-[#e7effe] font-bold text-[#075fcf]' : 'bg-white hover:bg-[#eef3fb]'}`}
          type="button"
          aria-pressed={view === 'product'}
          onClick={() => setView('product')}
        >
          Por produto
        </Button>
        <Button
          className={`rounded-lg border-0 px-2 py-[7px] text-xs text-[#172640] print:hidden ${view === 'customer' ? 'bg-[#e7effe] font-bold text-[#075fcf]' : 'bg-white hover:bg-[#eef3fb]'}`}
          type="button"
          aria-pressed={view === 'customer'}
          onClick={() => setView('customer')}
        >
          Por cliente
        </Button>
      </div>
      {!groups.size && (
        <p className="p-4 text-center text-[13px] text-[#586e8d]">
          {completed ? 'Nenhuma alocação registrada.' : 'Nenhuma compra elegível para distribuir.'}
        </p>
      )}
      {[...groups].map(([name, group]) => (
        <div key={name}>
          <h3 className="my-2 text-[13px]">{name}</h3>
          <ol className="mb-[14px] grid list-none gap-1.5 p-0">
            {group.map((row, index) => (
              <li
                className="grid grid-cols-[auto_minmax(0,1fr)_auto] items-center gap-2 rounded-[7px] bg-[#eef3fb] p-2.5 text-xs"
                key={row.purchase_request_id + ':' + index}
              >
                <span className="font-bold text-[#075fcf]">{index + 1}</span>
                <span className="text-[#075fcf]">
                  {row.batch_sequence ? batchLabel(row.batch_sequence) + ' · ' : ''}
                  {row[other]}
                  {row.request_code && ' · ' + row.request_code}
                </span>
                <strong>{number.format(row.allocated_quantity)}</strong>
              </li>
            ))}
          </ol>
        </div>
      ))}
      <p className="mt-1 text-xs leading-[1.45] text-[#586e8d]">
        {completed
          ? 'Quantidades gravadas na finalização.'
          : 'Prévia por lote mais antigo e ordem original. Os saldos são recalculados ao finalizar.'}
      </p>
    </section>
  );
}
