import { Button } from '@/components/ui/button.jsx';
import { Input } from '@/components/ui/input.jsx';
import { CheckboxField } from '@/components/ui/checkbox.jsx';
import { SelectField } from '@/components/ui/select-field.jsx';
import { SonnerAlert } from '@/components/ui/sonner-alert.jsx';
import React from 'react';
import { useCompanyAccess } from './hooks/use-company-access.js';
import SefazCertificateSettings from './components/SefazCertificateSettings.jsx';
import Sidebar from '../navigation/Sidebar.jsx';
import './company-access.css';

export default function CompanyAccess({
  api,
  role,
  company,
  companies,
  onChanged,
  onSelect,
  onBuyer,
  onSignOut,
}) {
  const {
    name,
    setName,
    cnpj,
    setCnpj,
    profiles,
    profilesLoading,
    sellerAccounts,
    salespeople,
    sellerUser,
    setSellerUser,
    salespersonId,
    setSalespersonId,
    selectedUser,
    setSelectedUser,
    selectedCompany,
    setSelectedCompany,
    makeDefault,
    setMakeDefault,
    creating,
    error,
    busy,
    uniqueProfiles,
    saveCompany,
    saveMembership,
    removeMembership,
    linkSeller,
    startNewCompany,
    validCnpj,
  } = useCompanyAccess({ api, role, company, companies, onChanged });
  return (
    <div className="rx-app rx-company-access-layout">
      <Sidebar
        items={[{ id: 'companies', label: 'Empresas e acessos' }]}
        active="companies"
        onNavigate={() => {}}
        moduleLabel="Administração"
        roleLabel="Administrador"
        accessLabel="Acesso Master"
        switchLabel="Compras"
        onSwitch={onBuyer}
        onSignOut={onSignOut}
      />
      <main className="rx-app rx-company-access">
        <header className="rx-header">
          <div>
            <span className="rx-eyebrow">IMPORT LASER / EMPRESAS</span>
            <h1>Empresas e acessos</h1>
            <p>Cadastre CNPJs recebedores e controle quais empresas cada perfil pode acessar.</p>
          </div>
        </header>
        {companies.length > 0 && (
          <section className="rx-card company-access-context">
            <h2>Empresa ativa</h2>
            <label>
              <span>Selecionar empresa</span>
              <SelectField
                value={company?.company_id || ''}
                onChange={(event) => onSelect(event.target.value)}
              >
                {companies.map((row) => (
                  <option key={row.company_id} value={row.company_id}>
                    {row.legal_name} · {row.cnpj}
                  </option>
                ))}
              </SelectField>
            </label>
          </section>
        )}
        {role === 'administrador' && (
          <>
            {company && <SefazCertificateSettings api={api} company={company} />}
            <form className="rx-card company-access-company-form" onSubmit={saveCompany}>
              <div className="company-access-section-heading">
                <span className="company-access-step">01</span>
                <div>
                  <h2>{creating ? 'Cadastrar empresa recebedora' : 'Dados da empresa'}</h2>
                  <p>Identificação fiscal usada na Conferência de NF-e.</p>
                </div>
              </div>
              {!creating && (
                <Button
                  type="button"
                  className="rx-secondary"
                  onClick={() => {
                    startNewCompany();
                  }}
                >
                  Nova empresa
                </Button>
              )}
              <label>
                <span>Razão social</span>
                <Input required value={name} onChange={(event) => setName(event.target.value)} />
              </label>
              <label>
                <span>CNPJ</span>
                <Input
                  required
                  inputMode="numeric"
                  maxLength={18}
                  value={cnpj}
                  onChange={(event) => setCnpj(event.target.value)}
                />
              </label>
              <Button className="rx-primary" disabled={busy || !validCnpj}>
                {creating ? 'Cadastrar empresa' : 'Salvar empresa'}
              </Button>
            </form>
            <form className="rx-card company-access-membership-form" onSubmit={saveMembership}>
              <div className="company-access-section-heading">
                <span className="company-access-step">02</span>
                <div>
                  <h2>Conceder acesso</h2>
                  <p>Escolha o perfil e a empresa que ele poderá acessar.</p>
                </div>
              </div>
              <label>
                <span>Perfil</span>
                <SelectField
                  required
                  value={selectedUser}
                  onChange={(event) => setSelectedUser(event.target.value)}
                >
                  <option value="">Selecione</option>
                  {uniqueProfiles.map((row) => (
                    <option key={row.user_id} value={row.user_id}>
                      {row.full_name} · {row.role}
                    </option>
                  ))}
                </SelectField>
              </label>
              <label>
                <span>Empresa</span>
                <SelectField
                  required
                  value={selectedCompany}
                  onChange={(event) => setSelectedCompany(event.target.value)}
                >
                  <option value="">Selecione</option>
                  {companies.map((row) => (
                    <option key={row.company_id} value={row.company_id}>
                      {row.legal_name}
                    </option>
                  ))}
                </SelectField>
              </label>
              <label className="company-access-default-field">
                <CheckboxField
                  type="checkbox"
                  checked={makeDefault}
                  onChange={(event) => setMakeDefault(event.target.checked)}
                />{' '}
                Empresa padrão
              </label>
              <Button
                className="rx-primary"
                disabled={busy || !selectedUser || !selectedCompany || !profiles.length}
              >
                Conceder acesso
              </Button>
            </form>
            <section className="rx-card company-access-membership-list">
              <div className="company-access-section-heading">
                <span className="company-access-step">03</span>
                <div>
                  <h2>Acessos concedidos</h2>
                  <p>Perfis autorizados e empresa vinculada.</p>
                </div>
                {!profilesLoading && (
                  <span className="company-access-count">
                    {profiles.filter((row) => row.company_id).length}
                  </span>
                )}
              </div>
              {profilesLoading ? (
                <p className="company-access-empty">Carregando acessos…</p>
              ) : profiles.some((row) => row.company_id) ? (
                <ul>
                  {profiles
                    .filter((row) => row.company_id)
                    .map((row) => (
                      <li key={`${row.user_id}:${row.company_id}`}>
                        <div className="company-access-member">
                          <strong>{row.full_name}</strong>
                          <span className="company-access-role">{row.role}</span>
                          <span className="company-access-member-company">
                            {companies.find((item) => item.company_id === row.company_id)
                              ?.legal_name || row.company_id}
                          </span>
                          {row.is_default && (
                            <span className="company-access-default">Empresa padrão</span>
                          )}
                        </div>
                        <Button
                          type="button"
                          className="rx-secondary"
                          disabled={busy}
                          onClick={() => removeMembership(row)}
                        >
                          Revogar
                        </Button>
                      </li>
                    ))}
                </ul>
              ) : (
                <p className="company-access-empty">Nenhum acesso concedido ainda.</p>
              )}
            </section>
            {sellerAccounts.length > 0 && (
              <form className="rx-card company-access-seller-form" onSubmit={linkSeller}>
                <div className="company-access-section-heading">
                  <span className="company-access-step">04</span>
                  <div>
                    <h2>Vincular conta de vendedor</h2>
                    <p>Associe o login ao cadastro usado nas solicitações.</p>
                  </div>
                </div>
                <label>
                  <span>Conta</span>
                  <SelectField
                    required
                    value={sellerUser}
                    onChange={(event) => setSellerUser(event.target.value)}
                  >
                    <option value="">Selecione</option>
                    {sellerAccounts.map((row) => (
                      <option key={row.user_id} value={row.user_id}>
                        {row.full_name}
                      </option>
                    ))}
                  </SelectField>
                </label>
                <label>
                  <span>Cadastro</span>
                  <SelectField
                    required
                    value={salespersonId}
                    onChange={(event) => setSalespersonId(event.target.value)}
                  >
                    <option value="">Selecione</option>
                    {salespeople.map((row) => (
                      <option key={row.id} value={row.id}>
                        {row.name}
                      </option>
                    ))}
                  </SelectField>
                </label>
                <Button className="rx-primary" disabled={busy || !sellerUser || !salespersonId}>
                  Vincular
                </Button>
              </form>
            )}
          </>
        )}
        {error && <SonnerAlert message={error} />}
      </main>
    </div>
  );
}
