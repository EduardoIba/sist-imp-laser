import React from 'react';
import { purchasedValue, purchaseDateLabel } from '../domain/purchases.js';
import { orderStage } from '../domain/orderWorkflow.js';
const currency = (n) =>
  Number(n || 0).toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' });
const statusStyles = {
  pendente: 'bg-[#eef1f7] text-[#526177]',
  comprado: 'bg-[#e2f8e9] text-[#13753c]',
  parcial: 'bg-[#fff1d5] text-[#97620a]',
  cancelado: 'bg-[#fce7e7] text-[#a52a2a]',
};

export default function RequestTable({
  rows,
  edit,
  cancel,
  remove,
  changeStatus,
  selected = [],
  onSelection,
  purchaseHistory = false,
  rowOffset = 0,
  returnOrder,
}) {
  const allSelected = !!rows.length && rows.every((row) => selected.includes(row.id));
  return (
    <div className="overflow-auto">
      <table>
        <thead>
          <tr>
            {onSelection && (
              <th>
                <input
                  type="checkbox"
                  aria-label="Selecionar todas as solicitações visíveis"
                  checked={allSelected}
                  ref={(node) => {
                    if (node)
                      node.indeterminate =
                        !allSelected && rows.some((row) => selected.includes(row.id));
                  }}
                  onChange={(e) =>
                    onSelection(
                      e.target.checked
                        ? [...new Set([...selected, ...rows.map((row) => row.id)])]
                        : selected.filter((id) => !rows.some((row) => row.id === id)),
                    )
                  }
                />
              </th>
            )}
            {[
              'Nº',
              'Data da compra',
              'Produto',
              'Cliente',
              ...(purchaseHistory ? ['Vendedor'] : []),
              'Fornecedor',
              'Quantidade',
              'Preço unitário',
              ...(purchaseHistory ? ['Valor comprado'] : []),
              'Status da compra',
              'Ações',
            ].map((title) => (
              <th key={title}>{title}</th>
            ))}
          </tr>
        </thead>
        <tbody>
          {rows.length ? (
            rows.map((row, index) => (
              <tr key={row.id}>
                {onSelection && (
                  <td>
                    <input
                      type="checkbox"
                      aria-label={`Selecionar solicitação ${rowOffset + index + 1}: ${row.sku}`}
                      checked={selected.includes(row.id)}
                      onChange={(e) =>
                        onSelection(
                          e.target.checked
                            ? [...selected, row.id]
                            : selected.filter((id) => id !== row.id),
                        )
                      }
                    />
                  </td>
                )}
                <td className="tabular-nums text-[#64748b]">{rowOffset + index + 1}</td>
                <td>{purchaseDateLabel(row)}</td>
                <td className="min-w-[180px] max-w-[360px] whitespace-normal leading-6">
                  {row.sku}
                  {returnOrder && (
                    <small className="mt-[5px] block text-[11px] text-[#7c899c]">
                      {orderStage(row) === 'generated' ? 'Pedido gerado' : 'Aguardando envio'}
                    </small>
                  )}
                </td>
                <td>{row.client}</td>
                {purchaseHistory && <td>{row.seller}</td>}
                <td>{row.supplier || '—'}</td>
                <td>
                  {purchaseHistory ? row.purchasedQty : row.quantity}
                  <small className="mt-[5px] block text-[11px] text-[#7c899c]">
                    {purchaseHistory
                      ? `${row.quantity} solicitada(s)`
                      : `${row.purchasedQty || 0} comprada(s)`}
                  </small>
                </td>
                <td>
                  {purchaseHistory
                    ? currency(row.unitCost)
                    : row.referenceUnitPrice != null && row.referenceUnitPrice !== ''
                      ? currency(row.referenceUnitPrice)
                      : Number(row.unitCost) > 0
                        ? currency(row.unitCost)
                        : '—'}
                </td>
                {purchaseHistory && <td>{currency(purchasedValue(row))}</td>}
                <td>
                  {changeStatus ? (
                    <select
                      className={`max-w-[170px] cursor-pointer rounded-[7px] border border-[#d6deeb] px-2 py-[5px] text-[11px] font-bold ${statusStyles[row.status.toLowerCase()] || statusStyles.pendente}`}
                      aria-label={`Status de ${row.sku}`}
                      value={row.status}
                      onChange={(e) => changeStatus(row, e.target.value)}
                    >
                      <option value="Pendente">Pendente</option>
                      <option value="Comprado">Comprado</option>
                      {row.status === 'Parcial' && (
                        <option value="Parcial" disabled>
                          Parcial (automático)
                        </option>
                      )}
                      <option value="Cancelado">Cancelado</option>
                    </select>
                  ) : (
                    <span
                      className={`rounded-[7px] px-2 py-[5px] text-[11px] font-bold ${statusStyles[row.status.toLowerCase()] || statusStyles.pendente}`}
                    >
                      {row.status}
                    </span>
                  )}
                </td>
                <td>
                  <button
                    className="mr-2 rounded-sm border-0 bg-transparent p-[3px] text-xs text-[#176fe0]"
                    onClick={() => edit(row)}
                  >
                    Editar
                  </button>
                  {(cancel || remove || returnOrder) && (
                    <details className="inline-block align-middle text-xs [&_summary]:cursor-pointer [&_summary]:p-1 [&_summary]:text-[#64748b] [&_div]:mt-2 [&_div]:flex [&_div]:gap-1.5">
                      <summary>Mais</summary>
                      <div>
                        {returnOrder && orderStage(row) === 'generated' && (
                          <button
                            className="mr-2 rounded-sm border-0 bg-transparent p-[3px] text-xs text-[#176fe0]"
                            onClick={() => returnOrder(row)}
                          >
                            Marcar pedido para refazer
                          </button>
                        )}
                        {cancel && row.status !== 'Cancelado' && (
                          <button
                            className="mr-2 rounded-sm border-0 bg-transparent p-[3px] text-xs text-[#176fe0] text-[#d44343]"
                            onClick={() => cancel(row)}
                          >
                            Cancelar
                          </button>
                        )}
                        {remove && (
                          <button
                            className="mr-2 rounded-sm border-0 bg-transparent p-[3px] text-xs text-[#176fe0] text-[#d44343]"
                            onClick={() => remove(row)}
                          >
                            Excluir
                          </button>
                        )}
                      </div>
                    </details>
                  )}
                </td>
              </tr>
            ))
          ) : (
            <tr>
              <td
                colSpan={9 + (onSelection ? 1 : 0) + (purchaseHistory ? 2 : 0)}
                className="p-[35px] text-center text-[#8390a3]"
              >
                Nenhuma solicitação encontrada.
              </td>
            </tr>
          )}
        </tbody>
      </table>
    </div>
  );
}
