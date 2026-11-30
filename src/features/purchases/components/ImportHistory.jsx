import React from 'react';
import { requestBatches } from '../domain/whatsapp.js';
export default function ImportHistory({
  db,
  visibleRows,
  includeEmpty,
  onOpen,
  onPrint,
  onDelete,
}) {
  const visible = new Set(visibleRows.map((row) => row.id));
  const batches = requestBatches(db).filter(
    (batch) =>
      batch.rows.some((row) => visible.has(row.id)) || (includeEmpty && !batch.rows.length),
  );
  return (
    <div className="mb-5 [&_label]:block [&_label]:max-w-[650px] [&_details]:mt-3 [&_details]:text-[13px]">
      <p className="text-sm text-[#7c899c]">
        Cada lote corresponde a um salvamento. Abra uma solicitação para consultar ou corrigir
        somente seus produtos.
      </p>
      <div className="overflow-auto">
        <table className="[&_td]:align-top">
          <thead>
            <tr>
              <th>Solicitação</th>
              <th>Fornecedor</th>
              <th>Produtos</th>
              <th>Salva em</th>
              <th>Situação das compras</th>
              <th>Ação</th>
            </tr>
          </thead>
          <tbody>
            {batches.length ? (
              batches.map((batch) => (
                <tr key={batch.id}>
                  <td>
                    {batch.label}
                    {batch.legacy && (
                      <small className="mt-[5px] block text-[11px] text-[#7c899c]">
                        Origem desconhecida; registros preservados sem formar um lote.
                      </small>
                    )}
                  </td>
                  <td>
                    {[...new Set(batch.rows.map((row) => row.supplier?.trim() || 'Não informado'))]
                      .sort((a, b) => a.localeCompare(b, 'pt-BR'))
                      .join(', ') || 'Não informado'}
                  </td>
                  <td>{batch.rows.length}</td>
                  <td>
                    {batch.createdAt
                      ? new Date(batch.createdAt).toLocaleString('pt-BR')
                      : 'Não informada'}
                  </td>
                  <td className="flex flex-wrap gap-1.5 [&>span]:rounded-md [&>span]:bg-[#eef1f7] [&>span]:px-2 [&>span]:py-1 [&>span]:text-[11px]">
                    {['Pendente', 'Parcial', 'Comprado', 'Cancelado'].map((status) => {
                      const count = batch.rows.filter((row) => row.status === status).length;
                      return count ? (
                        <span key={status}>
                          {count} {status.toLowerCase()}
                          {count > 1 ? '(s)' : ''}
                        </span>
                      ) : null;
                    })}
                  </td>
                  <td>
                    <button
                      className="cursor-pointer rounded-[10px] border border-[#d6deeb] bg-white px-[15px] py-[11px] text-[#34445b] disabled:cursor-not-allowed disabled:opacity-50"
                      aria-label={`Abrir ${batch.label}`}
                      onClick={() => onOpen(batch.id)}
                    >
                      Abrir
                    </button>{' '}
                    <button
                      type="button"
                      className="cursor-pointer rounded-[10px] border border-[#d6deeb] bg-white px-[15px] py-[11px] text-[#34445b] disabled:cursor-not-allowed disabled:opacity-50"
                      disabled={!batch.rows.length}
                      aria-label={`Imprimir ${batch.label}`}
                      onClick={() => onPrint(batch.id)}
                    >
                      Imprimir
                    </button>{' '}
                    {!batch.legacy && (
                      <button
                        type="button"
                        className="mr-2 rounded-sm border-0 bg-transparent p-[3px] text-xs text-[#176fe0] text-[#d44343]"
                        aria-label={`Excluir ${batch.label}`}
                        onClick={() => onDelete(batch.id)}
                      >
                        Excluir solicitação
                      </button>
                    )}
                  </td>
                </tr>
              ))
            ) : (
              <tr>
                <td className="p-[35px] text-center text-[#8390a3]" colSpan="6">
                  Nenhuma solicitação encontrada.
                </td>
              </tr>
            )}
          </tbody>
        </table>
      </div>
    </div>
  );
}
