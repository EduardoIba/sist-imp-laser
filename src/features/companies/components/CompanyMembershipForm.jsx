import { Button } from '@/components/ui/button.jsx';
import { CheckboxField } from '@/components/ui/checkbox.jsx';
import { SelectField } from '@/components/ui/select-field.jsx';
import React from 'react';

const cardClassName =
  'min-w-0 rounded-[14px] border border-[#e1e8f2] bg-white p-[22px] shadow-[0_8px_24px_#18345b0a] max-[640px]:p-4';
const fieldClassName = 'grid min-w-0 gap-[7px] text-xs font-semibold text-[#435b7c]';
const primaryButtonClassName =
  'min-h-[42px] justify-self-start rounded-lg border border-[#146fe5] bg-[#146fe5] px-4 py-[11px] font-semibold text-white hover:bg-[#0e5fc9]';

export default function CompanyMembershipForm({
  companies,
  profiles,
  selectedUser,
  setSelectedUser,
  selectedCompany,
  setSelectedCompany,
  makeDefault,
  setMakeDefault,
  busy,
  saveMembership,
}) {
  return (
    <form
      className={`${cardClassName} col-span-6 grid w-full content-start grid-cols-2 gap-4 max-[1023px]:col-span-1 max-[1023px]:gap-3`}
      onSubmit={saveMembership}
    >
      <div className="col-span-full flex min-w-0 items-start gap-3">
        <span className="grid size-[30px] shrink-0 place-items-center rounded-[9px] bg-[#eaf2ff] text-[11px] font-bold text-[#146fe5]">
          02
        </span>
        <div>
          <h2 className="mb-1.5 text-base tracking-[-0.015em] text-[#172640]">Conceder acesso</h2>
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
          {profiles.map((row) => (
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
  );
}
