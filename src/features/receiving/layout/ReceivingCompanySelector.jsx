import { SelectField } from '@/components/ui/select-field.jsx';
import React from 'react';
import { useReceiving } from '../workspace/ReceivingProvider.jsx';

export default function ReceivingCompanySelector() {
  const { company, companies = [], onCompanyChange } = useReceiving();

  return (
    <label className="company-context rx-company-context">
      Empresa recebedora
      <SelectField
      className="mt-1"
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
