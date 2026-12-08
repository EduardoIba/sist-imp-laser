import React from 'react';
import ReportSection from './ReportSection.jsx';
import ReportTable from './ReportTable.jsx';
import {
  bodyCellClassName,
  currency,
  emptyCellClassName,
  headingCellClassName,
  productCellClassName,
  totalHeadingCellClassName,
} from './report-constants.js';

export default function ProductRanking({ products, units, total }) {
  return (
    <ReportSection
      className="flex flex-1 flex-col"
      description={
        <>
          Ordenados por quantidade comprada. Códigos de modelos equivalentes são agrupados; os
          demais itens usam código principal ou descrição.
        </>
      }
    >
      <ReportTable fillHeight>
        <thead>
          <tr>
            {['Nº', 'Produto / SKU', 'Quantidade total comprada', 'Total comprado'].map((title) => (
              <th key={title} className={headingCellClassName}>
                {title}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {products.length ? (
            products.map((product, index) => (
              <tr key={product.name}>
                <td className={bodyCellClassName}>{index + 1}</td>
                <td className={`${bodyCellClassName} ${productCellClassName}`}>{product.name}</td>
                <td className={bodyCellClassName}>
                  <strong>{product.units.toLocaleString('pt-BR')}</strong>
                  <small className="mt-[5px] block text-[11px] leading-[1.5] text-[#7c899c]">
                    Soma de {product.items} registro(s) de compra
                  </small>
                </td>
                <td className={bodyCellClassName}>{currency(product.total)}</td>
              </tr>
            ))
          ) : (
            <tr>
              <td className={emptyCellClassName} colSpan="4">
                Nenhum item comprado nos filtros selecionados.
              </td>
            </tr>
          )}
        </tbody>
        <tfoot>
          <tr>
            <th className={totalHeadingCellClassName} colSpan="2">
              Total geral
            </th>
            <th className={totalHeadingCellClassName}>{units.toLocaleString('pt-BR')}</th>
            <th className={totalHeadingCellClassName}>{currency(total)}</th>
          </tr>
        </tfoot>
      </ReportTable>
    </ReportSection>
  );
}
