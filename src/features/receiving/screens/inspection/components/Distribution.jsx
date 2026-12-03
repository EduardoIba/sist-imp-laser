import { Button } from '@/components/ui/button.jsx';
import React, { useState } from 'react';
import { batchLabel } from '../../shared/reports/ReceivingReports.jsx';
import { number } from '../../../domain/receivingWorkflow.js';

export default function Distribution({ rows, completed }) {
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
    <section className="rx-card rx-distribution">
      <h2>{completed ? 'Distribuição registrada' : 'Distribuição sugerida'}</h2>
      <div className="rx-segments" role="group" aria-label="Visualização da distribuição">
        <Button type="button" aria-pressed={view === 'product'} onClick={() => setView('product')}>
          Por produto
        </Button>
        <Button
          type="button"
          aria-pressed={view === 'customer'}
          onClick={() => setView('customer')}
        >
          Por cliente
        </Button>
      </div>
      {!groups.size && (
        <p className="rx-empty">
          {completed
            ? 'Nenhuma alocação registrada.'
            : 'Informe as quantidades físicas para ver as alocações previstas.'}
        </p>
      )}
      {[...groups].map(([name, group]) => (
        <div className="rx-distribution-group" key={name}>
          <h3>{name}</h3>
          <ol>
            {group.map((row, index) => (
              <li key={row.purchase_request_id + ':' + index}>
                <span>{index + 1}</span>
                <span>
                  {row.batch_sequence ? batchLabel(row.batch_sequence) + ' · ' : ''}
                  {row[other]}
                </span>
                <strong>{number.format(row.allocated_quantity)}</strong>
              </li>
            ))}
          </ol>
        </div>
      ))}
      <p className="rx-caption">
        {completed
          ? 'Quantidades gravadas na finalização.'
          : 'Prévia por lote mais antigo e ordem original. Os saldos são recalculados ao finalizar.'}
      </p>
    </section>
  );
}
