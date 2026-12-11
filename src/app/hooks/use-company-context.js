import { useEffect, useState } from 'react';
import { ROLE_VALUES } from '../../shared/auth/roles.js';

const companyKey = 'importlaser-company';

export function useCompanyContext(api, session, setError) {
  const [role, setRole] = useState(null);
  const [companies, setCompanies] = useState([]);
  const [companyId, setCompanyId] = useState(() => sessionStorage.getItem(companyKey) || '');
  const [loading, setLoading] = useState(Boolean(session));

  useEffect(() => {
    if (!session) {
      setRole(null);
      setCompanies([]);
      setLoading(false);
      return undefined;
    }
    if (role) return undefined;

    let active = true;
    setLoading(true);
    async function load() {
      try {
        const profile = await api.rpc('current_profile_role');
        if (!ROLE_VALUES.includes(profile)) {
          throw new Error('Seu usuário precisa de um perfil ativo da Import Laser.');
        }
        const rows = await api.rpc('list_accessible_companies');
        if (!active) return;
        setCompanies(rows);
        selectAvailableCompany(rows);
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

  useEffect(() => {
    if (!session || !role) return undefined;
    let active = true;
    async function checkAccess() {
      const current = await api.rpc('current_profile_role').catch(() => undefined);
      if (active && current === null) {
        setRole(null);
        setCompanies([]);
        setError('Seu acesso está desativado. Procure o administrador.');
      }
    }
    void checkAccess();
    const interval = setInterval(checkAccess, 30000);
    window.addEventListener('focus', checkAccess);
    return () => {
      active = false;
      clearInterval(interval);
      window.removeEventListener('focus', checkAccess);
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
    selectCompany,
    refreshCompanies,
    loading,
  };
}
