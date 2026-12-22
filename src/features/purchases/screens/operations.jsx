import SupplierCatalog from '../components/SupplierCatalog.jsx';
import React from 'react';
import BuyerLots from '../components/BuyerLots.jsx';
import PurchaseLayout from '../layout/PurchaseLayout.jsx';
import { usePurchases } from '../workspace/PurchasesProvider.jsx';

function Operations({ mode, title }) {
  const { api, company, buyerId } = usePurchases();
  return (
    <PurchaseLayout title={title}>
      {api && company ? (
        <BuyerLots
          key={JSON.stringify([buyerId, company.company_id])}
          buyerId={buyerId}
          api={api}
          company={company}
          mode={mode}
        />
      ) : (
        <p className="panel">Este fluxo está disponível na conta conectada.</p>
      )}
    </PurchaseLayout>
  );
}

export function BuyerInboxScreen() {
  return <Operations mode="inbox" title="Solicitações recebidas" />;
}

export function BuyerLotsScreen() {
  return <Operations mode="lots" title="Lotes de compra" />;
}

export function BuyerSuppliersScreen() {
  const { api } = usePurchases();
  return (
    <PurchaseLayout title="Fornecedores">
      {api ? (
        <SupplierCatalog api={api} />
      ) : (
        <p className="panel">O catálogo central está disponível na conta conectada.</p>
      )}
    </PurchaseLayout>
  );
}

export function BuyerPendingScreen() {
  return <Operations mode="pending" title="Pendências de Compras" />;
}
