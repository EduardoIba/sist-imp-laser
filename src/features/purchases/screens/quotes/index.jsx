import CompanyPicker from '@/features/companies/components/CompanyPicker.jsx';
import BuyerBudgets from '@/features/purchases/components/BuyerBudgets.jsx';
import PurchaseLayout from '../../layout/PurchaseLayout.jsx';
import { usePurchases } from '../../workspace/PurchasesProvider.jsx';
import React from 'react';

export default function QuotesScreen() {
  const { api, company, companyOptions = [], onCompanyChange } = usePurchases();
  return (
    <PurchaseLayout title="Orçamentos">
      {companyOptions.length > 1 && (
        <CompanyPicker companies={companyOptions} company={company} onSelect={onCompanyChange} />
      )}
      {api && company && <BuyerBudgets key={company.company_id} api={api} company={company} />}
    </PurchaseLayout>
  );
}
