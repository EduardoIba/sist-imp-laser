import { useState } from 'react';

export function useSellerAccountForm({ api, reloadSellerAccounts, run }) {
  const [sellerUser, setSellerUser] = useState('');
  const [salespersonId, setSalespersonId] = useState('');

  async function linkSeller(event) {
    event.preventDefault();
    await run(async () => {
      await api.rpc('link_seller_account', {
        target_user: sellerUser,
        target_salesperson: salespersonId,
      });
      await reloadSellerAccounts();
    });
  }

  return { sellerUser, setSellerUser, salespersonId, setSalespersonId, linkSeller };
}
