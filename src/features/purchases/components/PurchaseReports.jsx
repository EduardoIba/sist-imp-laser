import React from 'react';
import { usePurchaseReports } from '../hooks/use-purchase-reports.js';
import ProductRanking from './purchase-reports/ProductRanking.jsx';
import PurchaseHistory from './purchase-reports/PurchaseHistory.jsx';
import PendingRequests from './purchase-reports/PendingRequests.jsx';
import PurchaseReportFilters from './purchase-reports/PurchaseReportFilters.jsx';
import PurchaseReportTabs from './purchase-reports/PurchaseReportTabs.jsx';
import PurchaseReportTotals from './purchase-reports/PurchaseReportTotals.jsx';
import PurchaseSummaryTable from './purchase-reports/PurchaseSummaryTable.jsx';
import { mutedClassName, panelClassName } from './purchase-reports/report-constants.js';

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
  seller,
  setSeller,
}) {
  const [activeTab, setActiveTab] = React.useState('products');
  const reportState = usePurchaseReports({
    seller,
    rows,
    period,
    supplier,
    search,
    onCustomPeriod,
    savedDates,
    onDatesChange,
  });
  const {
    dates,
    client,
    setClient,
    groupBy,
    setGroupBy,
    invalid,
    report,
    names,
    changeDate,
    summaries,
  } = reportState;

  return (
    <>
      <div className={panelClassName}>
        <h2 className="mb-4 mt-0 text-[17px] font-semibold">Relatórios de compras</h2>
        <p className={`${mutedClassName} mb-4`}>
          Confira as compras pela data em que foram realizadas, para comparar com as vendas do
          cliente ou vendedor.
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
      </div>
      <div className={panelClassName}>
        {invalid ? (
          <p
            role="alert"
            className="whitespace-pre-wrap rounded-lg bg-[#fce7e7] p-3 text-[13px] text-[#a52a2a]"
          >
            A data inicial não pode ser posterior à data final.
          </p>
        ) : (
          <>
            <PurchaseReportTabs selectedTab={activeTab} onSelect={setActiveTab} />
            <div
              id={`purchase-report-panel-${activeTab}`}
              role="tabpanel"
              aria-labelledby={`purchase-report-tab-${activeTab}`}
              tabIndex={0}
              className="flex min-h-110 flex-col"
            >
              {activeTab === 'products' ? (
                <ProductRanking
                  products={report.byProduct}
                  units={report.units}
                  total={report.total}
                />
              ) : activeTab === 'history' ? (
                <PurchaseHistory purchases={report.purchases} edit={edit} />
              ) : (
                <PendingRequests
                  rows={pendingRows}
                  client={client}
                  seller={seller}
                  dates={dates}
                  edit={edit}
                />
              )}
            </div>
          </>
        )}
      </div>
    </>
  );
}
