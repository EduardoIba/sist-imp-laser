import { SonnerAlert } from '@/components/ui/sonner-alert.jsx';
import React from 'react';
import { ROLE } from '../../shared/auth/roles.js';
import Sidebar from '../navigation/Sidebar.jsx';
import WorkspacePageHeader from '@/components/WorkspacePageHeader.jsx';
import { useCompanyAccess } from './hooks/use-company-access.js';
import CompanyPicker from './components/CompanyPicker.jsx';
import CompanyDetailsForm from './components/CompanyDetailsForm.jsx';
import CompanyMembershipForm from './components/CompanyMembershipForm.jsx';
import CompanyMembershipList from './components/CompanyMembershipList.jsx';
import SellerAccountForm from './components/SellerAccountForm.jsx';
import SefazCertificateSettings from './components/SefazCertificateSettings.jsx';
import ManagedAccounts from './components/ManagedAccounts.jsx';

export default function CompanyAccess({ api, role, company, companies, onChanged, onSelect }) {
  const access = useCompanyAccess({ api, role, company, companies, onChanged });

  return (
    <div className="flex min-h-screen overflow-x-clip bg-[#f3f6fb] max-[700px]:flex-col">
      <Sidebar />
      <main className="flex min-h-screen min-w-0 flex-1 flex-col bg-[#f3f6fb] p-8 px-9 text-[#172640] max-[1023px]:p-6 max-[640px]:gap-3 max-[640px]:px-[13px] max-[640px]:pt-5 max-[640px]:pb-7">
        <WorkspacePageHeader
          module="EMPRESAS"
          title="Empresas e acessos"
          description="Cadastre CNPJs recebedores e controle quais empresas cada perfil pode acessar."
        />
        <div className="flex w-full flex-col gap-4">
          <CompanyPicker companies={companies} company={company} onSelect={onSelect} />
          {role === ROLE.ADMINISTRATOR && (
            <>
              {company && <SefazCertificateSettings api={api} company={company} />}
              <div className="grid w-full grid-cols-12 gap-4.5 max-[1023px]:grid-cols-1">
                <ManagedAccounts
                  api={api}
                  companies={companies}
                  memberships={access.profiles}
                  onChanged={access.reloadDirectory}
                />
                <CompanyDetailsForm
                  name={access.name}
                  setName={access.setName}
                  cnpj={access.cnpj}
                  setCnpj={access.setCnpj}
                  creating={access.creating}
                  busy={access.busy}
                  validCnpj={access.validCnpj}
                  saveCompany={access.saveCompany}
                  startNewCompany={access.startNewCompany}
                />
                <CompanyMembershipForm
                  companies={companies}
                  profiles={access.uniqueProfiles}
                  selectedUser={access.selectedUser}
                  setSelectedUser={access.setSelectedUser}
                  selectedCompany={access.selectedCompany}
                  setSelectedCompany={access.setSelectedCompany}
                  makeDefault={access.makeDefault}
                  setMakeDefault={access.setMakeDefault}
                  busy={access.busy}
                  saveMembership={access.saveMembership}
                />
                <CompanyMembershipList
                  profiles={access.profiles}
                  companies={companies}
                  profilesLoading={access.profilesLoading}
                  busy={access.busy}
                  removeMembership={access.removeMembership}
                />
                {access.sellerAccounts.length > 0 && (
                  <SellerAccountForm
                    sellerAccounts={access.sellerAccounts}
                    salespeople={access.salespeople}
                    sellerUser={access.sellerUser}
                    setSellerUser={access.setSellerUser}
                    salespersonId={access.salespersonId}
                    setSalespersonId={access.setSalespersonId}
                    busy={access.busy}
                    linkSeller={access.linkSeller}
                  />
                )}
              </div>
            </>
          )}
          {access.error && <SonnerAlert message={access.error} />}
        </div>
      </main>
    </div>
  );
}
