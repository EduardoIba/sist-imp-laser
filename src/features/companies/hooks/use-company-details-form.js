import { useState } from 'react';

const digits = (value) =>
  String(value || '')
    .replace(/\D/g, '')
    .slice(0, 14);

export function useCompanyDetailsForm({ api, company, companies, onChanged, run }) {
  const [name, setName] = useState(company?.legal_name || '');
  const [cnpj, setCnpj] = useState(company?.cnpj || '');
  const [creating, setCreating] = useState(!company);

  async function saveCompany(event) {
    event.preventDefault();
    await run(async () => {
      const id = await api.rpc('manage_company', {
        target: creating ? null : company?.company_id || null,
        legal_name: name.trim(),
        document: digits(cnpj),
        active: true,
      });
      if (!companies.length) {
        await api.rpc('set_company_membership', {
          target_user: (await api.user()).id,
          target_company: id,
          allowed: true,
          make_default: true,
        });
      }
      await onChanged();
    });
  }

  function startNewCompany() {
    setCreating(true);
    setName('');
    setCnpj('');
  }

  return {
    name,
    setName,
    cnpj,
    setCnpj: (value) => setCnpj(digits(value)),
    creating,
    saveCompany,
    startNewCompany,
    validCnpj: digits(cnpj).length === 14,
  };
}
