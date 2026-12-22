import React, { useEffect, useState } from 'react';
import { history } from '../domain/companyHistory.js';
export default function CompanyHistory({ api, company, request }) {
  const [state, set] = useState({});
  useEffect(() => {
    if (!api || !company) return;
    let current = true;
    set({});
    history(api, company, () => current)
      .then((rows) => {
        if (current) set({ rows });
      })
      .catch((error) => {
        if (current) set({ error });
      });
    return () => {
      current = false;
    };
  }, [api, company]);
  if (!api || !company) return <p>Selecione uma empresa na conta conectada.</p>;
  if (state.error)
    return (
      <p role="alert">
        {state.error.code === '42501' || [401, 403].includes(state.error.status)
          ? 'Acesso negado a esta empresa.'
          : 'Falha ao carregar compras.'}
      </p>
    );
  if (!state.rows) return <p role="status">Carregando compras…</p>;
  if (!state.rows.length && request === undefined) return <p>Nenhuma compra efetivada.</p>;
  const rows =
    request === undefined ? state.rows : state.rows.filter((row) => row.request === request);
  if (!rows.length) return <p>Nenhuma compra para este item.</p>;
  return <HistoryTable rows={rows} />;
}

const dateTime = new Intl.DateTimeFormat('pt-BR', {
  timeZone: 'America/Sao_Paulo',
  dateStyle: 'short',
  timeStyle: 'medium',
});
const decimal = (value) => (value == null ? null : String(value).replace('.', ','));
const money = (value) =>
  value == null ? null : 'R$ ' + decimal(value).replace(/(,\d\d\d*?)0+$/, '$1');
export function HistoryTable({ rows }) {
  return (
    <div className="max-h-[65vh] max-w-full overflow-auto" tabIndex={0}>
      <table className="w-full whitespace-nowrap text-left text-sm">
        <caption>
          Horário de Brasília. Nomes e referências conforme cadastro atual. Traço indica dado
          indisponível.
        </caption>
        <thead className="sticky top-0 bg-white">
          <tr>
            {[
              'Data e hora',
              'Produto',
              'Referência',
              'Cliente',
              'Fornecedor',
              'Quantidade',
              'Unitário',
              'Total',
              'Responsável',
              'Lote',
              'Solicitação',
              'Situação',
            ].map((label) => (
              <th key={label} className="p-2">
                {label}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {rows.map((r) => (
            <tr key={r.id} className="border-t">
              {[
                r.purchased
                  ? dateTime.format(new Date(r.purchased))
                  : r.date?.split('-').reverse().join('/'),
                r.product,
                r.reference ||
                  (r.quoted_reference ? 'Ref. do orçamento: ' + r.quoted_reference : null),
                r.customer,
                r.supplier,
                decimal(r.quantity)?.replace(/,0+$/, ''),
                money(r.price),
                money(r.total),
                r.author,
                r.batch ?? r.batch_id,
                r.request_code,
                r.status === 'voided'
                  ? 'Anulada'
                  : r.operation === 'correction'
                    ? 'Correção'
                    : 'Ativa',
              ].map((value, i) => (
                <td className="p-2" key={i}>
                  {value || '—'}
                </td>
              ))}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
