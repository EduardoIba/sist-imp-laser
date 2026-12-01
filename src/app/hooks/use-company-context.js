import { useEffect, useState } from 'react';

const companyKey = 'importlaser-company';

export function useCompanyContext(api, session, setError) {
  const [role, setRole] = useState(null);
  const [companies, setCompanies] = useState([]);
  const [companyId, setCompanyId] = useState(() => sessionStorage.getItem(companyKey) || '');
  const [section, setSection] = useState('buyer');
  const [loading, setLoading] = useState(Boolean(session));

  useEffect(() => {
    if (!session) {
      setRole(null);
      setCompanies([]);
      setSection('buyer');
      setLoading(false);
      return undefined;
    }
    if (role) return undefined;

    let active = true;
    setLoading(true);
    async function load() {
      try {
        const profile = await api.rpc('current_profile_role');
        if (!profile) throw new Error('Seu usuário precisa de um perfil ativo da Import Laser.');
        const rows = await api.rpc('list_accessible_companies');
        if (!active) return;
        setCompanies(rows);
        selectAvailableCompany(rows);
        setSection(profile === 'conferente' ? 'receiving' : 'buyer');
        setRole(profile);
      } catch (failure) {
        if (active) setError(failure.message);
      } finally {
        if (active) setLoading(false);
      }
    }
    load();
    return () => {
      active = false;
    };
  }, [api, role, session, setError]);

  function selectAvailableCompany(rows) {
    const selected =
      rows.find((row) => row.company_id === companyId) ||
      rows.find((row) => row.is_default) ||
      rows[0];
    if (selected) selectCompany(selected.company_id);
  }

  async function refreshCompanies() {
    const rows = await api.rpc('list_accessible_companies');
    setCompanies(rows);
    selectAvailableCompany(rows);
  }

  function selectCompany(id) {
    setCompanyId(id);
    sessionStorage.setItem(companyKey, id);
  }

  return {
    role,
    companies,
    companyId,
    section,
    setSection,
    selectCompany,
    refreshCompanies,
    loading,
  };
}
