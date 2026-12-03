import React from 'react';
import { ROLE } from '@/shared/auth/roles.js';
import { useReceiving } from '../../workspace/ReceivingProvider.jsx';
import ReceivingPageHeader from '../../layout/ReceivingPageHeader.jsx';
import ReceivingCompanySelector from '../../layout/ReceivingCompanySelector.jsx';
import Catalog from './components/Catalog.jsx';

export default function CatalogScreen() {
  const { api, role, data, run, loadLists, setFeedback, busy } = useReceiving();
  if (role !== ROLE.ADMINISTRATOR) return null;

  return (
    <>
      <ReceivingPageHeader
        title="Cadastro fiscal"
        description="Vincule fornecedores, produtos e equivalências usados na conferência."
        companySelector={<ReceivingCompanySelector />}
      />
      <Catalog
        api={api}
        suppliers={data.suppliers.filter((row) => row.is_active)}
        products={data.products}
        run={(action) =>
          run(async () => {
            await action();
            await loadLists();
            setFeedback('Cadastro atualizado.');
          })
        }
        busy={busy}
      />
    </>
  );
}
