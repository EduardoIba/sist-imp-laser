import React from 'react';
import { number } from '../../../domain/receivingWorkflow.js';
const types = {
  shortage: 'Falta física · verificar entrega',
  excess: 'Excedente físico · revisar sobra',
  unassigned: 'Sem destinação · separar mercadoria',
  waiting: 'Aguardando recebimento · acompanhar entrega',
  unknown: 'Produto sem vínculo · revisar identificação',
  ambiguous: 'Identidade ambígua · revisar vínculo',
  substitution: 'Substituição · conferir decisão',
  packaging: 'Embalagem · revisar unidade',
};
export default function Exceptions({ issues, note, completed, alerts = [] }) {
  return (
    <section
      className="grid gap-3 rounded-xl bg-white p-4 text-sm"
      aria-label="Pendências e divergências"
    >
      <h2 className="font-bold">Pendências e divergências ({issues.length})</h2>
      {!issues.length && <p>Sem ocorrências.</p>}
      {issues.map(({ type, quantity, item, distributed, row }, index) => (
        <div key={index} className="rounded-lg bg-amber-50 p-3">
          <strong>
            {types[type]} · {number.format(quantity)}
          </strong>
          <p>
            {item.description} · {item.supplier_product_code} · {note.supplierName}
          </p>
          <p>
            NF-e {item.invoiced_quantity} · Conferido {item.received} · Distribuído{' '}
            {number.format(distributed)}
          </p>
          {row && (
            <p>
              {row.customer_name} · Lote {row.batch_sequence} · {row.request_code} · Saldo comprado
              inicial {row.pending_quantity}
            </p>
          )}
          <small>{completed ? 'Registrada' : 'Prévia'}</small>
        </div>
      ))}
      {completed &&
        alerts.map((alert) => (
          <p key={alert.id}>
            {alert.description} · {alert.status === 'resolved' ? 'Resolvida' : 'Aberta'}{' '}
            {alert.resolution_notes}
          </p>
        ))}
    </section>
  );
}
