import React from 'react';
import { purchaseDateLabel } from '../../domain/purchases.js';
import { lastPaidPrices } from '../../domain/purchaseReports.js';
import ReportTable from './ReportTable.jsx';
import {
  bodyCellClassName,
  currency,
  emptyCellClassName,
  headingCellClassName,
  mutedClassName,
  panelClassName,
  productCellClassName,
} from './report-constants.js';

export default function LastPaidPrices({ rows, supplier, search }) {
  const matches = lastPaidPrices(rows, { supplier, search });
  return (
    <section className={panelClassName}>
      <h2 className="mb-5 mt-0 text-[17px] font-semibold">Último preço unitário pago</h2>
      <p className={`${mutedClassName} mb-4`}>
        Pesquise um produto ou SKU no campo Pesquisar acima. Esta consulta usa o histórico completo
        e o fornecedor selecionado, independentemente do período do painel.
      </p>
      {search.trim() ? (
        <ReportTable>
          <thead>
            <tr>
              {[
                'Produto / SKU',
                'Fornecedor',
                'Preço pago por unidade',
                'Data da compra',
                'Quantidade daquela compra',
              ].map((title) => (
                <th key={title} className={headingCellClassName}>
                  {title}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {matches.length ? (
              matches.map((row) => (
                <tr key={JSON.stringify([row.sku, row.supplier])}>
                  <td className={`${bodyCellClassName} ${productCellClassName}`}>{row.sku}</td>
                  <td className={bodyCellClassName}>{row.supplier || 'Não informado'}</td>
                  <td className={bodyCellClassName}>
                    <strong className="text-base text-[#15243b]">
                      {row.prices.map(currency).join(' / ')}
                    </strong>
                    {row.ambiguous && (
                      <small className="mt-[5px] block max-w-[300px] whitespace-normal text-[11px] leading-[1.5] text-[#7c899c]">
                        Mais de um preço na mesma data, sem horário suficiente para definir o
                        último.
                      </small>
                    )}
                    {row.hasUndated && (
                      <small className="mt-[5px] block max-w-[300px] whitespace-normal text-[11px] leading-[1.5] text-[#7c899c]">
                        {row.purchaseDate
                          ? 'Há compras sem data. Referência entre as compras datadas.'
                          : 'Compra sem data: não é possível confirmar qual foi a última.'}
                      </small>
                    )}
                  </td>
                  <td className={bodyCellClassName}>{purchaseDateLabel(row)}</td>
                  <td className={bodyCellClassName}>
                    {row.candidates.length === 1
                      ? row.purchasedQty
                      : 'Vários registros na mesma data'}
                  </td>
                </tr>
              ))
            ) : (
              <tr>
                <td className={emptyCellClassName} colSpan="5">
                  Nenhuma compra efetivada encontrada para o produto e fornecedor pesquisados.
                </td>
              </tr>
            )}
          </tbody>
        </ReportTable>
      ) : (
        <p className={mutedClassName}>
          Exemplo: TN2340. São exibidos preços reais de compras, sem usar cotações ou médias.
        </p>
      )}
    </section>
  );
}
