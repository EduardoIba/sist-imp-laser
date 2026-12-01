import BuyerBudgets from '@/features/purchases/components/BuyerBudgets.jsx';
import PurchaseLayout from '../../layout/PurchaseLayout.jsx';
import { usePurchases } from '../../workspace/PurchasesProvider.jsx';
import React from 'react';

export default function QuotesScreen() {
  const { api, company } = usePurchases();
  return (
    <PurchaseLayout title="Orçamentos">
      {api && company && <BuyerBudgets api={api} company={company} />}
    </PurchaseLayout>
  );
}
