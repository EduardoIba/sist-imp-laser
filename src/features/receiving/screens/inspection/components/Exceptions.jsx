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
export default function Exceptions({ groups, note, completed }) {
  return (
    <section
      className="grid gap-3 rounded-xl bg-white p-4 text-sm"
      aria-label="Pendências e divergências"
    >
      <h2 className="font-bold">Pendências e divergências ({groups.length})</h2>
      {!groups.length && <p>Sem ocorrências.</p>}
      {groups.map(({ key, item, distributed, difference, reasons }) => (
        <div key={key} className="grid gap-2 rounded-lg bg-amber-50 p-3 [overflow-wrap:anywhere]">
          <strong>
            {item
              ? [
                  item.item_number && 'Item ' + item.item_number,
                  item.supplier_product_code,
                  item.description,
                ]
                  .filter(Boolean)
                  .join(' · ')
              : 'Ocorrência da NF-e'}
          </strong>
          <p>{note.supplierName}</p>
          {item && (
            <p>
              Faturado {number.format(item.invoiced_quantity)} · Conferido{' '}
              {item.received === '' ? '—' : number.format(item.received)} · Distribuído{' '}
              {number.format(distributed)} · Diferença{' '}
              {difference == null ? '—' : (difference > 0 ? '+' : '') + number.format(difference)}
            </p>
          )}
          <ul className="grid gap-2">
            {reasons.map(({ type, quantity, row, records }, index) => (
              <li key={index} className="border-t border-amber-200 pt-1">
                <strong>
                  {types[type] ?? 'Ocorrência'}
                  {quantity != null && ' · ' + number.format(quantity)}
                </strong>
                {row && (
                  <p>
                    {row.customer_name} · Lote {row.batch_sequence} · {row.request_code} · Saldo
                    comprado inicial {row.pending_quantity}
                  </p>
                )}
                {!records.length && (
                  <small className="block">{completed ? 'Na finalização' : 'Prévia'}</small>
                )}
                {records.map((record, i) => (
                  <p key={record.id ?? i}>
                    {!/^(Produto desconhecido|Falta fisica|Excedente fisico)$/i.test(
                      record.description,
                    ) && record.description + ' · '}
                    {completed ? (record.status === 'resolved' ? 'Resolvida' : 'Aberta') : 'Prévia'}{' '}
                    {record.resolution_notes}
                  </p>
                ))}
              </li>
            ))}
          </ul>
        </div>
      ))}
    </section>
  );
}
