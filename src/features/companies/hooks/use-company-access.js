import { useEffect, useState } from 'react';
import { ROLE } from '../../../shared/auth/roles.js';

const digits = (value) =>
  String(value || '')
    .replace(/\D/g, '')
    .slice(0, 14);

export function useCompanyAccess({ api, role, company, companies, onChanged }) {
  const [name, setName] = useState(company?.legal_name || '');
  const [cnpj, setCnpj] = useState(company?.cnpj || '');
  const [profiles, setProfiles] = useState([]);
  const [profilesLoading, setProfilesLoading] = useState(role === ROLE.ADMINISTRATOR);
  const [sellerAccounts, setSellerAccounts] = useState([]);
  const [salespeople, setSalespeople] = useState([]);
  const [sellerUser, setSellerUser] = useState('');
  const [salespersonId, setSalespersonId] = useState('');
  const [selectedUser, setSelectedUser] = useState('');
  const [selectedCompany, setSelectedCompany] = useState(company?.company_id || '');
  const [makeDefault, setMakeDefault] = useState(false);
  const [creating, setCreating] = useState(!company);
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const uniqueProfiles = [...new Map(profiles.map((row) => [row.user_id, row])).values()];

  useEffect(() => {
    if (role !== ROLE.ADMINISTRATOR) {
      setProfilesLoading(false);
      return undefined;
    }
    let active = true;
    setProfilesLoading(true);
    Promise.all([
      api.rpc('list_company_memberships'),
      api.rpc('list_seller_accounts'),
      api.select('salespeople', { select: 'id,name', is_active: 'eq.true', order: 'name' }),
    ])
      .then(([members, accounts, people]) => {
        if (!active) return;
        setProfiles(members);
        setSellerAccounts(accounts);
        setSalespeople(people);
      })
      .catch((failure) => {
        if (active) setError(failure.message);
      })
      .finally(() => {
        if (active) setProfilesLoading(false);
      });
    return () => {
      active = false;
    };
  }, [api, role]);

  async function saveCompany(event) {
    event.preventDefault();
    setBusy(true);
    setError('');
    try {
      const id = await api.rpc('manage_company', {
        target: creating ? null : company?.company_id || null,
        legal_name: name.trim(),
        document: digits(cnpj),
        active: true,
      });
      if (!companies.length)
        await api.rpc('set_company_membership', {
          target_user: (await api.user()).id,
          target_company: id,
          allowed: true,
          make_default: true,
        });
      await onChanged();
    } catch (failure) {
      setError(failure.message);
    } finally {
      setBusy(false);
    }
  }

  async function saveMembership(event) {
    event.preventDefault();
    setBusy(true);
    setError('');
    try {
      await api.rpc('set_company_membership', {
        target_user: selectedUser,
        target_company: selectedCompany,
        allowed: true,
        make_default: makeDefault,
      });
      setProfiles(await api.rpc('list_company_memberships'));
    } catch (failure) {
      setError(failure.message);
    } finally {
      setBusy(false);
    }
  }

  async function removeMembership(row) {
    setBusy(true);
    setError('');
    try {
      await api.rpc('set_company_membership', {
        target_user: row.user_id,
        target_company: row.company_id,
        allowed: false,
        make_default: false,
      });
      setProfiles(await api.rpc('list_company_memberships'));
    } catch (failure) {
      setError(failure.message);
    } finally {
      setBusy(false);
    }
  }

  async function linkSeller(event) {
    event.preventDefault();
    setBusy(true);
    setError('');
    try {
      await api.rpc('link_seller_account', {
        target_user: sellerUser,
        target_salesperson: salespersonId,
      });
      setSellerAccounts(await api.rpc('list_seller_accounts'));
    } catch (failure) {
      setError(failure.message);
    } finally {
      setBusy(false);
    }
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
    validCnpj: digits(cnpj).length === 14,
  };
}
