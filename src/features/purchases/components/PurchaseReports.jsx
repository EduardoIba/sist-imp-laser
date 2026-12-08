import { Disclosure } from '@/components/ui/disclosure.jsx';
import { Input } from '@/components/ui/input.jsx';
import { SelectField } from '@/components/ui/select-field.jsx';
import React from 'react';
import { usePurchaseReports } from '../hooks/use-purchase-reports.js';
import Table from './RequestTable.jsx';
import { isPurchased, purchaseDateLabel } from '../domain/purchases.js';
import { lastPaidPrices } from '../domain/purchaseReports.js';

const currency = (value) =>
  Number(value || 0).toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' });
const panelClassName =
  'mb-5 rounded-[15px] border border-[#e6ebf2] bg-white p-[23px] shadow-[0_5px_20px_#233d6410]';
const mutedClassName = 'text-sm text-[#7c899c]';
const tableClassName = 'w-full border-collapse whitespace-nowrap text-xs';
const headingCellClassName = 'bg-[#f6f8fc] px-[11px] py-[13px] text-left text-[#64748b]';
const totalHeadingCellClassName = 'bg-[#eef4ff] px-[11px] py-[13px] text-left text-[#64748b]';
const bodyCellClassName = 'border-b border-[#edf1f6] px-[11px] py-[13px] align-top';
const emptyCellClassName = 'p-[35px] text-center text-[#8390a3]';
const productCellClassName = 'min-w-[180px] max-w-[360px] whitespace-normal leading-[1.5]';

function ReportTable({ children }) {
  return (
    <div className="overflow-x-auto">
      <table className={tableClassName}>{children}</table>
    </div>
  );
}

function ReportSection({ title, description, children }) {
  return (
    <section className="border-t border-[#edf1f6] py-[15px]">
      {title && <h3 className="m-0 text-[15px] font-semibold">{title}</h3>}
      {description && <p className={mutedClassName}>{description}</p>}
      {children}
    </section>
  );
}

function PurchaseReportFilters({ dates, changeDate, client, setClient, seller, setSeller, names }) {
  const labelClassName = 'flex min-w-[150px] flex-col gap-1.5 text-xs font-semibold text-[#53647c]';
  return (
    <div className="mb-5 mt-5 flex flex-wrap items-end gap-[13px]">
      <label className={labelClassName}>
        Compras de
        <Input
          aria-label="Data inicial da compra"
          type="date"
          value={dates.from}
          onChange={(event) => changeDate('from', event.target.value)}
        />
      </label>
      <label className={labelClassName}>
        Compras até
        <Input
          aria-label="Data final da compra"
          type="date"
          value={dates.to}
          onChange={(event) => changeDate('to', event.target.value)}
        />
      </label>
      <label className={labelClassName}>
        Cliente
        <SelectField
          aria-label="Cliente do relatório"
          className="w-full"
          value={client}
          onChange={(event) => setClient(event.target.value)}
        >
          <option value="">Todos os clientes</option>
          {names('client').map((name) => (
            <option key={name}>{name}</option>
          ))}
        </SelectField>
      </label>
      <label className={labelClassName}>
        Vendedor
        <SelectField
          aria-label="Vendedor do relatório"
          className="w-full"
          value={seller}
          onChange={(event) => setSeller(event.target.value)}
        >
          <option value="">Todos os vendedores</option>
          {names('seller').map((name) => (
            <option key={name}>{name}</option>
          ))}
        </SelectField>
      </label>
    </div>
  );
}

function PurchaseReportTotals({ report }) {
  return (
    <div className="flex flex-wrap justify-between gap-3 rounded-[10px] bg-[#eef4ff] p-4 text-[#1d477c]">
      <strong>Total efetivamente comprado: {currency(report.total)}</strong>
      <span className="text-[13px]">
        {report.purchases.length} registro(s) · {report.units.toLocaleString('pt-BR')} unidade(s)
        comprada(s)
      </span>
    </div>
  );
}

function PurchaseSummaryTable({ groupBy, setGroupBy, summaries, report }) {
  const groupHeading =
    groupBy === 'client' ? 'Cliente' : groupBy === 'seller' ? 'Vendedor' : 'Fornecedor';
  return (
    <ReportSection>
      <label className="mb-4 block max-w-[280px] text-xs font-semibold text-[#53647c]">
        Somar compras por
        <SelectField
          aria-label="Agrupar compras por"
          className="mt-1.5 w-full"
          value={groupBy}
          onChange={(event) => setGroupBy(event.target.value)}
        >
          <option value="client">Cliente</option>
          <option value="seller">Vendedor</option>
          <option value="supplier">Fornecedor</option>
        </SelectField>
      </label>
      <ReportTable>
        <thead>
          <tr>
            {[groupHeading, 'Registros de compra', 'Unidades compradas', 'Total comprado'].map(
              (title) => (
                <th key={title} className={headingCellClassName}>
                  {title}
                </th>
              ),
            )}
          </tr>
        </thead>
        <tbody>
          {summaries.length ? (
            summaries.map((group) => (
              <tr key={group.name}>
                <td className={bodyCellClassName}>{group.name}</td>
                <td className={bodyCellClassName}>{group.items}</td>
                <td className={bodyCellClassName}>{group.units}</td>
                <td className={bodyCellClassName}>{currency(group.total)}</td>
              </tr>
            ))
          ) : (
            <tr>
              <td className={emptyCellClassName} colSpan="4">
                Sem compras para os filtros selecionados.
              </td>
            </tr>
          )}
        </tbody>
        <tfoot>
          <tr>
            <th className={totalHeadingCellClassName}>Total geral</th>
            <th className={totalHeadingCellClassName}>{report.purchases.length}</th>
            <th className={totalHeadingCellClassName}>{report.units}</th>
            <th className={totalHeadingCellClassName}>{currency(report.total)}</th>
          </tr>
        </tfoot>
      </ReportTable>
    </ReportSection>
  );
}

function ProductRanking({ products, units, total }) {
  return (
    <ReportSection
      title="Itens mais comprados"
      description={
        <>
          Do maior para o menor em quantidade efetivamente comprada, conforme os filtros acima. Os
          códigos da lista de equivalências são somados independentemente do restante da descrição
          (ex.: CE310/CE310A, W1810/W1810X e CB540/CB540A). Outros produtos usam tipo e código
          principal ou descrição normalizada. Os registros originais são preservados.
        </>
      }
    >
      <ReportTable>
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

function PurchaseHistory({ purchases, edit }) {
  return (
    <ReportSection
      title="Histórico de compras"
      description="Somente quantidades efetivamente compradas. Pendentes, canceladas e cotações não contam como gasto."
    >
      <Table purchaseHistory rows={purchases} edit={edit} />
    </ReportSection>
  );
}

function PendingRequests({ rows, client, seller, dates, edit }) {
  const filteredRows = rows.filter((row) => {
    const date = isPurchased(row) ? row.purchaseDate : row.date;
    return (
      (!client || row.client === client) &&
      (!seller || row.seller === seller) &&
      (!dates.from || date >= dates.from) &&
      (!dates.to || date <= dates.to)
    );
  });

  return (
    <Disclosure className="block border-t border-[#edf1f6] py-[15px]">
      <summary>Solicitações pendentes</summary>
      <Table rows={filteredRows} edit={edit} />
    </Disclosure>
  );
}

export function LastPaidPrices({ rows, supplier, search }) {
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

export default function PurchaseReports({
  rows,
  pendingRows = [],
  period,
  supplier,
  search,
  onCustomPeriod,
  savedDates,
  onDatesChange,
  edit,
  initialSeller = '',
}) {
  const reportState = usePurchaseReports({
    rows,
    period,
    supplier,
    search,
    onCustomPeriod,
    savedDates,
    onDatesChange,
    initialSeller,
  });
  const {
    dates,
    client,
    setClient,
    seller,
    setSeller,
    groupBy,
    setGroupBy,
    invalid,
    report,
    names,
    changeDate,
    summaries,
  } = reportState;

  return (
    <div className={panelClassName}>
      <h2 className="mb-5 mt-0 text-[17px] font-semibold">Relatórios de compras</h2>
      <p className={`${mutedClassName} mb-4`}>
        Confira as compras pela data em que foram realizadas, para comparar com as vendas do cliente
        ou vendedor.
      </p>
      <PurchaseReportFilters
        dates={dates}
        changeDate={changeDate}
        client={client}
        setClient={setClient}
        seller={seller}
        setSeller={setSeller}
        names={names}
      />
      {invalid ? (
        <p
          role="alert"
          className="whitespace-pre-wrap rounded-lg bg-[#fce7e7] p-3 text-[13px] text-[#a52a2a]"
        >
          A data inicial não pode ser posterior à data final.
        </p>
      ) : (
        <>
          <PurchaseReportTotals report={report} />
          {report.missingDates > 0 && (
            <p className={`${mutedClassName} my-4`}>
              {report.missingDates} compra(s) antiga(s) sem data válida.{' '}
              {dates.from || dates.to
                ? 'Não entram neste período; selecione Todo o histórico para consultá-las e use Editar para informar a data correta.'
                : 'Estão incluídas no total, com data indicada como Não informada. Use Editar para informar a data correta.'}
            </p>
          )}
          <PurchaseSummaryTable
            groupBy={groupBy}
            setGroupBy={setGroupBy}
            summaries={summaries}
            report={report}
          />
          <ProductRanking products={report.byProduct} units={report.units} total={report.total} />
          <PurchaseHistory purchases={report.purchases} edit={edit} />
          <PendingRequests
            rows={pendingRows}
            client={client}
            seller={seller}
            dates={dates}
            edit={edit}
          />
        </>
      )}
    </div>
  );
}
