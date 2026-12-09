import { useMemo, useState } from 'react';

export function useCompanyMembershipsForm({ api, profiles, reloadProfiles, run }) {
  const [selectedUser, setSelectedUser] = useState('');
  const [selectedCompany, setSelectedCompany] = useState('');
  const [makeDefault, setMakeDefault] = useState(false);
  const uniqueProfiles = useMemo(
    () => [...new Map(profiles.map((row) => [row.user_id, row])).values()],
    [profiles],
  );

  async function saveMembership(event) {
    event.preventDefault();
    await run(async () => {
      await api.rpc('set_company_membership', {
        target_user: selectedUser,
        target_company: selectedCompany,
        allowed: true,
        make_default: makeDefault,
      });
      await reloadProfiles();
    });
  }

  async function removeMembership(row) {
    await run(async () => {
      await api.rpc('set_company_membership', {
        target_user: row.user_id,
        target_company: row.company_id,
        allowed: false,
        make_default: false,
      });
      await reloadProfiles();
    });
  }

  return {
    selectedUser,
    setSelectedUser,
    selectedCompany,
    setSelectedCompany,
    makeDefault,
    setMakeDefault,
    uniqueProfiles,
    saveMembership,
    removeMembership,
  };
}
