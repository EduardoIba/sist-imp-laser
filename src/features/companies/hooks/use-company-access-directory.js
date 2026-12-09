import { useEffect, useState } from 'react';
import { ROLE } from '../../../shared/auth/roles.js';

export function useCompanyAccessDirectory({ api, role, setError }) {
  const [profiles, setProfiles] = useState([]);
  const [profilesLoading, setProfilesLoading] = useState(role === ROLE.ADMINISTRATOR);
  const [sellerAccounts, setSellerAccounts] = useState([]);
  const [salespeople, setSalespeople] = useState([]);

  async function reloadProfiles() {
    setProfiles(await api.rpc('list_company_memberships'));
  }

  async function reloadSellerAccounts() {
    setSellerAccounts(await api.rpc('list_seller_accounts'));
  }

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
  }, [api, role, setError]);

  return {
    profiles,
    profilesLoading,
    sellerAccounts,
    salespeople,
    reloadProfiles,
    reloadSellerAccounts,
  };
}
