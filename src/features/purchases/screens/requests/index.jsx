import { Button } from '@/components/ui/button.jsx';
import { Disclosure } from '@/components/ui/disclosure.jsx';
import BulkRequestActions from '@/features/purchases/components/BulkRequestActions.jsx';
import ImportHistory from '@/features/purchases/components/ImportHistory.jsx';
import OrderMessages from '@/features/purchases/components/OrderMessages.jsx';
import Table from '@/features/purchases/components/RequestTable.jsx';
import PurchaseLayout from '../../layout/PurchaseLayout.jsx';
import { usePurchases } from '../../workspace/PurchasesProvider.jsx';
import CompanyPicker from '@/features/companies/components/CompanyPicker.jsx';
import React from 'react';
import CompanyHistory from '../../components/CompanyHistory.jsx';

export default function RequestsScreen() {
  const {
    companyOptions = [],
    onCompanyChange,
    requestsView,
    api,
    company,
    setRequestsView,
    db,
    filteredRows,
    period,
    setPeriod,
    supplier,
    setSupplier,
    filter,
    setFilter,
    openBatch,
    printBatch,
    deleteBatch,
    activeBatch,
    selectedIds,
    selectedRows,
    suppliers,
    generateOrder,
    bulkApply,
    setSelectedIds,
    orderGroups,
    orderVersion,
    confirmOrders,
    rows,
    edit,
    cancel,
    remove,
    returnOrder,
    changeStatus,
    setOrderGroups,
  } = usePurchases();
  return (
    <PurchaseLayout title="Registros de compras">
      <div className="panel">
        <div className="orderViews" role="tablist" aria-label="Solicitações e histórico">
          <Button
            type="button"
            role="tab"
            aria-selected={requestsView === 'current'}
            className={requestsView === 'current' ? 'active' : ''}
            onClick={() => setRequestsView('current')}
          >
            Solicitação atual
          </Button>
          <Button
            type="button"
            role="tab"
            aria-selected={requestsView === 'history'}
            className={requestsView === 'history' ? 'active' : ''}
            onClick={() => {
              setRequestsView('history');
              setPeriod('todos');
              setSupplier('Todos');
              setFilter('');
            }}
          >
            Histórico de solicitações
          </Button>
          <Button
            type="button"
            role="tab"
            aria-selected={requestsView === 'purchases'}
            className={requestsView === 'purchases' ? 'active' : ''}
            onClick={() => setRequestsView('purchases')}
          >
            Compras efetivadas
          </Button>
        </div>
        {requestsView === 'purchases' ? (
          <>
            {companyOptions.length > 1 && (
              <CompanyPicker
                companies={companyOptions}
                company={company}
                onSelect={onCompanyChange}
              />
            )}
            <CompanyHistory key={company?.company_id} company={company?.company_id} api={api} />
          </>
        ) : requestsView === 'history' ? (
          <ImportHistory
            db={db}
            visibleRows={filteredRows}
            includeEmpty={period === 'todos' && supplier === 'Todos' && !filter}
            onOpen={openBatch}
            onPrint={printBatch}
            onDelete={deleteBatch}
          />
        ) : activeBatch ? (
          <>
            <div className="panelHead">
              <h2>{activeBatch.label}</h2>
              <div className="batchActions">
                <span className="muted">{activeBatch.rows.length} produto(s)</span>
                <Button
                  type="button"
                  className="secondary"
                  disabled={!activeBatch.rows.length}
                  onClick={() => printBatch(activeBatch.id)}
                >
                  Imprimir
                </Button>
                {!activeBatch.legacy && (
                  <Button
                    type="button"
                    className="secondary danger"
                    onClick={() => deleteBatch(activeBatch.id)}
                  >
                    Excluir solicitação inteira
                  </Button>
                )}
              </div>
            </div>
            {activeBatch.legacy && (
              <p className="muted">
                Não foi possível recuperar o salvamento original destes registros. Eles permanecem
                sem lote, com seus dados preservados.
              </p>
            )}
            {activeBatch.originalMessage && (
              <Disclosure className="importSource">
                <summary>Mensagem original</summary>
                <pre className="sourceText">{activeBatch.originalMessage}</pre>
              </Disclosure>
            )}
            <p className="muted">
              Selecione os produtos desta solicitação. Gerar pedido cria uma mensagem por
              fornecedor.
            </p>
            {!!selectedRows.length && (
              <BulkRequestActions
                key={selectedRows.map((row) => row.id).join('|')}
                rows={selectedRows}
                suppliers={suppliers}
                sellers={db.sellers}
                onGenerate={generateOrder}
                onApply={bulkApply}
                onClear={() => {
                  setSelectedIds([]);
                  setOrderGroups(null);
                }}
              />
            )}
            {orderGroups && (
              <OrderMessages
                key={orderVersion}
                groups={orderGroups}
                onConfirm={confirmOrders}
                onClose={() => setOrderGroups(null)}
              />
            )}
            <Table
              rows={rows}
              edit={edit}
              cancel={cancel}
              remove={remove}
              returnOrder={returnOrder}
              changeStatus={changeStatus}
              selected={selectedIds}
              onSelection={(ids) => {
                setSelectedIds(ids);
                setOrderGroups(null);
              }}
            />
          </>
        ) : (
          <p className="muted">Importe uma nova solicitação ou abra um lote no histórico.</p>
        )}
      </div>
    </PurchaseLayout>
  );
}
