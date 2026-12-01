import { Button } from '@/components/ui/button.jsx';
import { Input } from '@/components/ui/input.jsx';
import { CheckboxField } from '@/components/ui/checkbox.jsx';
import { SelectField } from '@/components/ui/select-field.jsx';
import { SonnerAlert } from '@/components/ui/sonner-alert.jsx';
import React from 'react';
import { useCompanyAccess } from './hooks/use-company-access.js';
import SefazCertificateSettings from './components/SefazCertificateSettings.jsx';
import Sidebar from '../navigation/Sidebar.jsx';
import { ROLE } from '../../shared/auth/roles.js';

const cardClassName =
  'min-w-0 rounded-[14px] border border-[#e1e8f2] bg-white p-[22px] shadow-[0_8px_24px_#18345b0a] max-[640px]:p-4';
const fieldClassName = 'grid min-w-0 gap-[7px] text-xs font-semibold text-[#435b7c]';
const sectionHeadingClassName = 'col-span-full flex min-w-0 items-start gap-3';
const sectionStepClassName =
  'grid size-[30px] shrink-0 place-items-center rounded-[9px] bg-[#eaf2ff] text-[11px] font-bold text-[#146fe5]';
const primaryButtonClassName =
  'min-h-[42px] justify-self-start rounded-lg border border-[#146fe5] bg-[#146fe5] px-4 py-[11px] font-semibold text-white hover:bg-[#0e5fc9]';
const secondaryButtonClassName =
  'min-h-[42px] justify-self-start rounded-lg border border-[#d6deeb] bg-white px-[14px] py-2.5 font-semibold text-[#34445b] hover:bg-[#f5f8fc]';

export default function CompanyAccess({ api, role, company, companies, onChanged, onSelect }) {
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
    <div className="grid min-h-screen grid-cols-[256px_minmax(0,1fr)] overflow-x-clip bg-[#f3f6fb] max-[640px]:grid-cols-1">
      <Sidebar />
      <main className="col-start-2 row-start-1 grid min-h-screen min-w-0 grid-cols-12 content-start gap-[18px] bg-[#f3f6fb] p-[clamp(24px,4vw,52px)] text-[#172640] max-[1023px]:grid-cols-1 max-[1023px]:p-6 max-[640px]:col-start-1 max-[640px]:row-start-2 max-[640px]:gap-3 max-[640px]:px-3 max-[640px]:pt-[18px] max-[640px]:pb-7">
        <header className="col-span-full mx-auto mb-1 flex w-full min-w-0 flex-row items-center max-[640px]:flex-col max-[640px]:items-start max-[640px]:gap-3">
          <div>
            <span className="text-[11px] font-bold tracking-[0.09em] text-[#146fe5]">
              IMPORT LASER / EMPRESAS
            </span>
            <h1 className="my-2 mb-1.5 text-[clamp(28px,3vw,36px)] tracking-[-0.035em] text-[#172640]">
              Empresas e acessos
            </h1>
            <p className="max-w-[620px] leading-[1.55] text-[#65758d]">
              Cadastre CNPJs recebedores e controle quais empresas cada perfil pode acessar.
            </p>
          </div>
        </header>
        {companies.length > 0 && (
          <section
            className={`${cardClassName} col-span-full mx-0 grid w-full grid-cols-[minmax(150px,0.35fr)_minmax(0,1fr)] items-center gap-[18px] bg-[#f9fbff] max-[640px]:grid-cols-1 max-[640px]:gap-[13px]`}
          >
            <label className={fieldClassName}>
              <span>Selecionar empresa ativa</span>
              <SelectField
                className="min-h-11 w-full min-w-0 rounded-lg border-[#dce4ef] bg-white text-[#172640]"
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
        {role === ROLE.ADMINISTRATOR && (
          <>
            {company && <SefazCertificateSettings api={api} company={company} />}
            <div className="col-span-full grid w-full grid-cols-12 gap-[18px] max-[1023px]:grid-cols-1">
              <form
                className={`${cardClassName} col-span-6 grid w-full content-start grid-cols-2 gap-4 max-[1023px]:col-span-1 max-[1023px]:gap-3`}
                onSubmit={saveCompany}
              >
                <div className={sectionHeadingClassName}>
                  <span className={sectionStepClassName}>01</span>
                  <div>
                    <h2 className="mb-1.5 text-base tracking-[-0.015em] text-[#172640]">
                      {creating ? 'Cadastrar empresa recebedora' : 'Dados da empresa'}
                    </h2>
                    <p className="text-xs leading-6 text-[#65758d]">
                      Identificação fiscal usada na Conferência de NF-e.
                    </p>
                  </div>
                </div>
                {!creating && (
                  <Button
                    type="button"
                    className={`${secondaryButtonClassName} col-span-full`}
                    onClick={() => {
                      startNewCompany();
                    }}
                  >
                    Nova empresa
                  </Button>
                )}
                <label className={fieldClassName}>
                  <span>Razão social</span>
                  <Input
                    className="min-h-11 rounded-lg border-[#dce4ef] bg-white text-[#172640]"
                    required
                    value={name}
                    onChange={(event) => setName(event.target.value)}
                  />
                </label>
                <label className={fieldClassName}>
                  <span>CNPJ</span>
                  <Input
                    className="min-h-11 rounded-lg border-[#dce4ef] bg-white text-[#172640]"
                    required
                    inputMode="numeric"
                    maxLength={18}
                    value={cnpj}
                    onChange={(event) => setCnpj(event.target.value)}
                  />
                </label>
                <Button
                  className={`${primaryButtonClassName} col-span-full`}
                  disabled={busy || !validCnpj}
                >
                  {creating ? 'Cadastrar empresa' : 'Salvar empresa'}
                </Button>
              </form>
              <form
                className={`${cardClassName} col-span-6 grid w-full content-start grid-cols-2 gap-4 max-[1023px]:col-span-1 max-[1023px]:gap-3`}
                onSubmit={saveMembership}
              >
                <div className={sectionHeadingClassName}>
                  <span className={sectionStepClassName}>02</span>
                  <div>
                    <h2 className="mb-1.5 text-base tracking-[-0.015em] text-[#172640]">
                      Conceder acesso
                    </h2>
                    <p className="text-xs leading-6 text-[#65758d]">
                      Escolha o perfil e a empresa que ele poderá acessar.
                    </p>
                  </div>
                </div>
                <label className={fieldClassName}>
                  <span>Perfil</span>
                  <SelectField
                    className="min-h-11 w-full min-w-0 rounded-lg border-[#dce4ef] bg-white text-[#172640]"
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
                <label className={fieldClassName}>
                  <span>Empresa</span>
                  <SelectField
                    className="min-h-11 w-full min-w-0 rounded-lg border-[#dce4ef] bg-white text-[#172640]"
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
                <label className="col-span-1 flex min-h-11 items-center gap-2 self-end text-xs font-semibold text-[#435b7c] max-[640px]:col-span-full">
                  <CheckboxField
                    type="checkbox"
                    className="m-0 size-[17px] shrink-0"
                    checked={makeDefault}
                    onChange={(event) => setMakeDefault(event.target.checked)}
                  />{' '}
                  Empresa padrão
                </label>
                <Button
                  className={`${primaryButtonClassName} col-span-full`}
                  disabled={busy || !selectedUser || !selectedCompany || !profiles.length}
                >
                  Conceder acesso
                </Button>
              </form>
              <section
                className={`${cardClassName} col-span-7 w-full self-start max-[1023px]:col-span-1`}
              >
                <div className="mb-2.5 flex min-w-0 items-center gap-3">
                  <span className={sectionStepClassName}>03</span>
                  <div>
                    <h2 className="mb-1.5 text-base tracking-[-0.015em] text-[#172640]">
                      Acessos concedidos
                    </h2>
                    <p className="text-xs leading-6 text-[#65758d]">
                      Perfis autorizados e empresa vinculada.
                    </p>
                  </div>
                  {!profilesLoading && (
                    <span className="ml-auto grid h-[30px] min-w-[30px] place-items-center rounded-full bg-[#f1f5fa] px-2 text-xs font-bold text-[#435b7c]">
                      {profiles.filter((row) => row.company_id).length}
                    </span>
                  )}
                </div>
                {profilesLoading ? (
                  <p className="m-0 rounded-[9px] border border-dashed border-[#cbd6e4] bg-[#f9fbfe] p-[14px] text-[13px] text-[#65758d]">
                    Carregando acessos…
                  </p>
                ) : profiles.some((row) => row.company_id) ? (
                  <ul className="m-0 grid list-none gap-2 p-0">
                    {profiles
                      .filter((row) => row.company_id)
                      .map((row) => (
                        <li
                          key={`${row.user_id}:${row.company_id}`}
                          className="flex min-w-0 items-center justify-between gap-4 rounded-[9px] border border-[#edf1f6] bg-[#fbfcfe] p-3 max-[640px]:items-start max-[640px]:flex-col max-[640px]:gap-2.5"
                        >
                          <div className="flex min-w-0 flex-wrap items-center gap-x-2.5 gap-y-[7px] break-words">
                            <strong className="text-[13px] text-[#172640]">{row.full_name}</strong>
                            <span className="rounded-full bg-[#edf2f8] px-2 py-1 text-[10px] font-bold text-[#52647e]">
                              {row.role}
                            </span>
                            <span className="basis-full text-xs text-[#65758d]">
                              {companies.find((item) => item.company_id === row.company_id)
                                ?.legal_name || row.company_id}
                            </span>
                            {row.is_default && (
                              <span className="rounded-full bg-[#eaf2ff] px-2 py-1 text-[10px] font-bold text-[#125bb4]">
                                Empresa padrão
                              </span>
                            )}
                          </div>
                          <Button
                            type="button"
                            className={`${secondaryButtonClassName} max-[640px]:self-start`}
                            disabled={busy}
                            onClick={() => removeMembership(row)}
                          >
                            Revogar
                          </Button>
                        </li>
                      ))}
                  </ul>
                ) : (
                  <p className="m-0 rounded-[9px] border border-dashed border-[#cbd6e4] bg-[#f9fbfe] p-[14px] text-[13px] text-[#65758d]">
                    Nenhum acesso concedido ainda.
                  </p>
                )}
              </section>
              {sellerAccounts.length > 0 && (
                <form
                  className={`${cardClassName} col-span-5 grid w-full content-start grid-cols-2 gap-4 max-[1023px]:col-span-1 max-[1023px]:gap-3`}
                  onSubmit={linkSeller}
                >
                  <div className={sectionHeadingClassName}>
                    <span className={sectionStepClassName}>04</span>
                    <div>
                      <h2 className="mb-1.5 text-base tracking-[-0.015em] text-[#172640]">
                        Vincular conta de vendedor
                      </h2>
                      <p className="text-xs leading-6 text-[#65758d]">
                        Associe o login ao cadastro usado nas solicitações.
                      </p>
                    </div>
                  </div>
                  <label className={fieldClassName}>
                    <span>Conta</span>
                    <SelectField
                      className="min-h-11 w-full min-w-0 rounded-lg border-[#dce4ef] bg-white text-[#172640]"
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
                  <label className={fieldClassName}>
                    <span>Cadastro</span>
                    <SelectField
                      className="min-h-11 w-full min-w-0 rounded-lg border-[#dce4ef] bg-white text-[#172640]"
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
                  <Button
                    className={`${primaryButtonClassName} col-span-full`}
                    disabled={busy || !sellerUser || !salespersonId}
                  >
                    Vincular
                  </Button>
                </form>
              )}
            </div>
          </>
        )}
        {error && <SonnerAlert message={error} />}
      </main>
    </div>
  );
}
