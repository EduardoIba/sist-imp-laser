import { Button } from '@/components/ui/button.jsx';
import LastPaidPrices from '@/features/purchases/components/purchase-reports/LastPaidPrices.jsx';
import PurchaseLayout from '../../layout/PurchaseLayout.jsx';
import { usePurchases } from '../../workspace/PurchasesProvider.jsx';
import { currency } from '../../utils/format.js';
import React from 'react';
import BuyerLots from '@/features/purchases/components/BuyerLots.jsx';
import { SCREEN } from '@/features/navigation/screens.js';
import { useSidebarNavigation } from '@/features/navigation/use-sidebar-navigation.js';

export default function DashboardScreen() {
  const { navigateTo } = useSidebarNavigation();
  const {
    api,
    company,
    db,
    supplier,
    filter,
    suppliers,
    total,
    pending,
    purchases,
    dashboardReport,
    by,
    setReportSeller,
    setTab,
  } = usePurchases();
  return (
    <PurchaseLayout title="Visão geral">
      <>
        {api && company && (
          <section className="grid gap-3">
            <div className="flex flex-wrap gap-2">
              <Button onClick={() => navigateTo(SCREEN.BUYER_INBOX)}>
                Ver solicitações recebidas
              </Button>
              <Button variant="outline" onClick={() => navigateTo(SCREEN.BUYER_LOTS)}>
                Abrir lotes de compra
              </Button>
            </div>
            <BuyerLots api={api} company={company} mode="overview" />
          </section>
        )}
        <section className="stats">
          <article>
            <span>Total gasto no período</span>
            <strong>{currency(total)}</strong>
            <small>Compras efetivadas</small>
          </article>
          <article>
            <span>Solicitações pendentes</span>
            <strong>{pending}</strong>
            <small>Inclui solicitações parciais</small>
          </article>
          <article>
            <span>Compras parciais</span>
            <strong>{purchases.filter((r) => r.status === 'Parcial').length}</strong>
            <small>Compra ainda incompleta</small>
          </article>
        </section>
        <LastPaidPrices rows={db.requests} supplier={supplier} search={filter} />
        <div className="panel">
          <h2 className="text-lg font-semibold">Compras por fornecedor</h2>
          {suppliers.map((s) => {
            const v = by('supplier').find((x) => x[0] === s)?.[1] || 0;
            return (
              <div className="barRow" key={s}>
                <div>
                  <span>{s}</span>
                  <b>{currency(v)}</b>
                </div>
                <div className="track">
                  <div style={{ width: `${total ? (100 * v) / total : 0}%` }} />
                </div>
              </div>
            );
          })}
        </div>
        <div className="panel sellerRanking">
          <h2 className="text-lg font-semibold">Ranking de compras por vendedor</h2>
          <p className="muted">
            Valores efetivamente comprados, do maior para o menor, conforme os filtros acima.
          </p>
          {dashboardReport.bySeller.length ? (
            dashboardReport.bySeller.map((entry, index) => (
              <div className="barRow" key={entry.name}>
                <div>
                  <span>
                    {index + 1}.{' '}
                    <Button
                      type="button"
                      className="link"
                      aria-label={`Ver compras de ${entry.name}`}
                      onClick={() => {
                        setReportSeller(entry.name);
                        setTab('Relatórios');
                        window.scrollTo(0, 0);
                      }}
                    >
                      {entry.name}
                    </Button>
                  </span>
                  <b>{currency(entry.total)}</b>
                </div>
                <div className="track">
                  <div style={{ width: `${total ? (100 * entry.total) / total : 0}%` }} />
                </div>
              </div>
            ))
          ) : (
            <p className="muted">Nenhuma compra efetivada nos filtros selecionados.</p>
          )}
        </div>
      </>
    </PurchaseLayout>
  );
}
