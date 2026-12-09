import { Button } from '@/components/ui/button.jsx';
import { Input } from '@/components/ui/input.jsx';
import React from 'react';

const cardClassName =
  'min-w-0 rounded-[14px] border border-[#e1e8f2] bg-white p-[22px] shadow-[0_8px_24px_#18345b0a] max-[640px]:p-4';
const fieldClassName = 'grid min-w-0 gap-[7px] text-xs font-semibold text-[#435b7c]';
const primaryButtonClassName =
  'min-h-[42px] justify-self-start rounded-lg border border-[#146fe5] bg-[#146fe5] px-4 py-[11px] font-semibold text-white hover:bg-[#0e5fc9]';
const secondaryButtonClassName =
  'min-h-[42px] justify-self-start rounded-lg border border-[#d6deeb] bg-white px-[14px] py-2.5 font-semibold text-[#34445b] hover:bg-[#f5f8fc]';

function SectionHeading({ creating }) {
  return (
    <div className="col-span-full flex min-w-0 items-start gap-3">
      <span className="grid size-[30px] shrink-0 place-items-center rounded-[9px] bg-[#eaf2ff] text-[11px] font-bold text-[#146fe5]">
        01
      </span>
      <div>
        <h2 className="mb-1.5 text-base tracking-[-0.015em] text-[#172640]">
          {creating ? 'Cadastrar empresa recebedora' : 'Dados da empresa'}
        </h2>
        <p className="text-xs leading-6 text-[#65758d]">
          Identificação fiscal usada na Conferência de NF-e.
        </p>
      </div>
    </div>
  );
}

export default function CompanyDetailsForm({
  name,
  setName,
  cnpj,
  setCnpj,
  creating,
  busy,
  validCnpj,
  saveCompany,
  startNewCompany,
}) {
  return (
    <form
      className={`${cardClassName} col-span-6 grid w-full content-start grid-cols-2 gap-4 max-[1023px]:col-span-1 max-[1023px]:gap-3`}
      onSubmit={saveCompany}
    >
      <SectionHeading creating={creating} />
      {!creating && (
        <Button
          type="button"
          className={`${secondaryButtonClassName} col-span-full`}
          onClick={startNewCompany}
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
  );
}
