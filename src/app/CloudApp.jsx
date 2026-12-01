import { SelectField } from '@/components/ui/select-field.jsx';
import React from 'react';
import Receiving, { Occurrences } from '../features/receiving/components/Receiving.jsx';
import LoginScreen from '../features/auth/LoginScreen.jsx';
import CompanyAccess from '../features/companies/CompanyAccess.jsx';
import SellerRequests from '../features/purchases/components/SellerRequests.jsx';
import { useBuyerWorkspace } from './hooks/use-buyer-workspace.js';
import { useCloudSession } from './hooks/use-cloud-session.js';
import { useCompanyContext } from './hooks/use-company-context.js';

export default function CloudApp({ Buyer, url, publishableKey }) {
  const { api, session, error, setError, busy, retryAt, signIn, signOut } = useCloudSession(
    url,
    publishableKey,
  );
  const companyContext = useCompanyContext(api, session, setError);
  const { role, companies, companyId, section, setSection, selectCompany, refreshCompanies } =
    companyContext;
  const {
    workspace,
    loading: workspaceLoading,
    ready: workspaceReady,
    saveBuyer,
    resolve,
  } = useBuyerWorkspace(api, session, role, section, setError);

  if (!session)
    return (
      <LoginScreen key="login" onSubmit={signIn} busy={busy} retryAt={retryAt} error={error} />
    );
  if (!role || companyContext.loading || workspaceLoading || !workspaceReady)
    return <LoginScreen key="profile" checkingProfile onSignOut={signOut} error={error} />;

  const activeCompany = companies.find((row) => row.company_id === companyId);
  if (section === 'companies' || (!activeCompany && role === 'administrador'))
    return (
      <CompanyAccess
        api={api}
        role={role}
        company={activeCompany}
        companies={companies}
        onChanged={refreshCompanies}
        onBuyer={() => setSection('buyer')}
        onSelect={(id) => {
          selectCompany(id);
          setSection('buyer');
        }}
        onSignOut={signOut}
      />
    );
  if (!activeCompany)
    return (
      <LoginScreen
        key="company"
        checkingProfile
        onSignOut={signOut}
        error="Seu perfil não tem acesso a uma empresa ativa. Solicite acesso ao administrador."
      />
    );
  if (role === 'vendedor')
    return <SellerRequests api={api} company={activeCompany} onSignOut={signOut} />;
  if (section === 'receiving')
    return (
      <>
        <label className="company-context">
          Empresa recebedora
          <SelectField value={companyId} onChange={(event) => selectCompany(event.target.value)}>
            {companies.map((row) => (
              <option key={row.company_id} value={row.company_id}>
                {row.legal_name} · {row.cnpj}
              </option>
            ))}
          </SelectField>
        </label>
        <Receiving
          api={api}
          role={role}
          company={activeCompany}
          userId={session.user?.id}
          onBuyer={role === 'administrador' ? () => setSection('buyer') : undefined}
          onSignOut={signOut}
          sessionError={error}
          key={activeCompany.company_id}
        />
      </>
    );

  return (
    <Buyer
      cloudData={workspace}
      saveCloud={saveBuyer}
      role={role}
      onModuleSwitch={role === 'administrador' ? () => setSection('receiving') : undefined}
      onSignOut={signOut}
      sessionError={error}
      occurrences={<Occurrences alerts={workspace.alerts || []} onResolve={resolve} />}
      company={activeCompany}
      companyOptions={companies}
      onCompanyChange={selectCompany}
      onManageCompanies={role === 'administrador' ? () => setSection('companies') : undefined}
      api={api}
    />
  );
}
