import { Disclosure } from '@/components/ui/disclosure.jsx';
import { Button } from '@/components/ui/button.jsx';
import { CheckboxField } from '@/components/ui/checkbox.jsx';
import { SelectField } from '@/components/ui/select-field.jsx';
import { PopoverDisclosure } from '@/components/ui/popover-disclosure.jsx';
import React from 'react';
import { purchasedValue, purchaseDateLabel } from '../domain/purchases.js';
import { orderStage } from '../domain/orderWorkflow.js';
const currency = (n) =>
  Number(n || 0).toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' });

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
  fillHeight = false,
}) {
  const allSelected = !!rows.length && rows.every((row) => selected.includes(row.id));
  return (
    <div className={`tableWrap ${fillHeight ? 'min-h-0 flex flex-1 flex-col' : ''}`}>
      <table className={fillHeight ? 'min-h-0 flex-1' : ''}>
        <thead>
          <tr>
            {onSelection && (
              <th>
                <CheckboxField
                  aria-label="Selecionar todas as solicitações visíveis"
                  checked={
                    allSelected
                      ? true
                      : rows.some((row) => selected.includes(row.id))
                        ? 'indeterminate'
                        : false
                  }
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
                    <CheckboxField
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
                <td className="rowNumber">{rowOffset + index + 1}</td>
                <td>{purchaseDateLabel(row)}</td>
                <td className="productCell">
                  {row.sku}
                  {returnOrder && (
                    <small className="orderStageLabel">
                      {orderStage(row) === 'generated' ? 'Pedido gerado' : 'Aguardando envio'}
                    </small>
                  )}
                </td>
                <td>{row.client}</td>
                {purchaseHistory && <td>{row.seller}</td>}
                <td>{row.supplier || '—'}</td>
                <td>
                  {purchaseHistory ? row.purchasedQty : row.quantity}
                  <small className="quantityBought">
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
                    <SelectField
                      className={'status statusSelect ' + row.status.toLowerCase()}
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
                    </SelectField>
                  ) : (
                    <span className={'status ' + row.status.toLowerCase()}>{row.status}</span>
                  )}
                </td>
                <td>
                  <Button className="link" onClick={() => edit(row)}>
                    Editar
                  </Button>
                  {(cancel || remove || returnOrder) && (
                    <PopoverDisclosure className="rowActions">
                      <summary>Mais</summary>
                      <div>
                        {returnOrder && orderStage(row) === 'generated' && (
                          <Button className="link" onClick={() => returnOrder(row)}>
                            Marcar pedido para refazer
                          </Button>
                        )}
                        {cancel && row.status !== 'Cancelado' && (
                          <Button className="link danger" onClick={() => cancel(row)}>
                            Cancelar
                          </Button>
                        )}
                        {remove && (
                          <Button className="link danger" onClick={() => remove(row)}>
                            Excluir
                          </Button>
                        )}
                      </div>
                    </PopoverDisclosure>
                  )}
                </td>
              </tr>
            ))
          ) : (
            <tr>
              <td colSpan={9 + (onSelection ? 1 : 0) + (purchaseHistory ? 2 : 0)} className="empty">
                Nenhuma solicitação encontrada.
              </td>
            </tr>
          )}
        </tbody>
      </table>
    </div>
  );
}
