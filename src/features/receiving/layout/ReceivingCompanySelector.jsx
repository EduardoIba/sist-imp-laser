import { SelectField } from '@/components/ui/select-field.jsx';
import React from 'react';
import { useReceiving } from '../workspace/ReceivingProvider.jsx';

export default function ReceivingCompanySelector() {
  const { company, companies = [], onCompanyChange } = useReceiving();

  return (
    <label className="grid min-w-0 flex-[0_1_auto] gap-[7px] text-xs font-semibold text-[#435b7c] max-[640px]:w-full">
      Empresa recebedora
      <SelectField
        className="mt-1 min-h-[42px] w-full max-w-[min(36vw,320px)] rounded-[7px] border border-transparent bg-[#eef3fb] px-[11px] py-[10px] text-[13px] text-[#172640] max-[640px]:max-w-full"
        value={company?.company_id || ''}
        onChange={(event) => onCompanyChange?.(event.target.value)}
      >
        {companies.map((row) => (
          <option key={row.company_id} value={row.company_id}>
            {row.legal_name} · {row.cnpj}
          </option>
        ))}
      </SelectField>
    </label>
  );
}
