import { SelectField } from '@/components/ui/select-field.jsx';
import React from 'react';

const fieldClassName = 'grid min-w-0 gap-[7px] text-xs font-semibold text-[#435b7c]';

export default function CompanyPicker({ companies, company, onSelect }) {
  if (!companies.length) return null;

  return (
    <section className="grid min-w-0 grid-cols-[minmax(150px,0.35fr)_minmax(0,1fr)] items-center gap-[18px] rounded-[14px] border border-[#e1e8f2] bg-[#f9fbff] p-[22px] shadow-[0_8px_24px_#18345b0a] max-[640px]:grid-cols-1 max-[640px]:gap-[13px] max-[640px]:p-4">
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
  );
}
