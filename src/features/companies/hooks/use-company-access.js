import { useCompanyAccessDirectory } from './use-company-access-directory.js';
import { useCompanyAccessOperations } from './use-company-access-operations.js';
import { useCompanyDetailsForm } from './use-company-details-form.js';
import { useCompanyMembershipsForm } from './use-company-memberships-form.js';
import { useSellerAccountForm } from './use-seller-account-form.js';

export function useCompanyAccess({ api, role, company, companies, onChanged }) {
  const operations = useCompanyAccessOperations();
  const directory = useCompanyAccessDirectory({ api, role, setError: operations.setError });
  const details = useCompanyDetailsForm({
    api,
    company,
    companies,
    onChanged,
    run: operations.run,
  });
  const memberships = useCompanyMembershipsForm({
    api,
    profiles: directory.profiles,
    reloadProfiles: directory.reloadProfiles,
    run: operations.run,
  });
  const sellerAccount = useSellerAccountForm({
    api,
    reloadSellerAccounts: directory.reloadSellerAccounts,
    run: operations.run,
  });

  return {
    ...details,
    profiles: directory.profiles,
    profilesLoading: directory.profilesLoading,
    sellerAccounts: directory.sellerAccounts,
    salespeople: directory.salespeople,
    reloadDirectory: () =>
      Promise.all([directory.reloadProfiles(), directory.reloadSellerAccounts()]),
    ...memberships,
    ...sellerAccount,
    error: operations.error,
    busy: operations.busy,
  };
}
