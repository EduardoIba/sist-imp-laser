import { useState } from 'react';
import { addSupplier } from '@/shared/data/catalogs.js';
import { renameSeller, removeSeller } from '@/shared/data/sellers.js';
import { useConfirm } from '@/components/ui/confirm-provider.jsx';

export function useSettings({ db, updateRecords, notify, editing, form, setForm }) {
  const confirmAction = useConfirm();
  const [newSeller, setNewSeller] = useState('');
  const [newSupplier, setNewSupplier] = useState('');
  const [editingSeller, setEditingSeller] = useState(null);
  const [sellerName, setSellerName] = useState('');

  async function addNewSupplier(event) {
    event.preventDefault();
    try {
      const next = addSupplier(db, newSupplier);
      if (await updateRecords(next)) {
        setNewSupplier('');
        notify('Fornecedor adicionado com sucesso.');
      }
    } catch (error) {
      notify(error.message);
    }
  }

  async function addNewSeller(event) {
    event.preventDefault();
    if (newSeller.trim() && !db.sellers.includes(newSeller.trim())) {
      if (await updateRecords({ ...db, sellers: [...db.sellers, newSeller.trim()] }))
        setNewSeller('');
    }
  }

  async function saveSeller(event) {
    event.preventDefault();
    try {
      const updated = renameSeller(db, editingSeller, sellerName);
      if (!(await updateRecords(updated))) return;
      setForm((previous) => ({
        ...previous,
        seller: previous.seller === editingSeller ? sellerName.trim() : previous.seller,
      }));
      setEditingSeller(null);
      setSellerName('');
      notify('Vendedor atualizado com sucesso.');
    } catch (error) {
      notify(error.message);
    }
  }

  async function deleteSeller(name) {
    if (
      !(await confirmAction(
        'Excluir o vendedor ' +
          name +
          ' do cadastro? As solicitações e compras anteriores serão preservadas.',
      ))
    )
      return;
    try {
      const next = removeSeller(db, name);
      if (!(await updateRecords(next))) return;
      if (editingSeller === name) {
        setEditingSeller(null);
        setSellerName('');
      }
      if (!editing && form.seller === name)
        setForm((previous) => ({ ...previous, seller: next.sellers[0] || '' }));
      notify('Vendedor excluído do cadastro. Histórico preservado.');
    } catch (error) {
      notify(error.message);
    }
  }

  return {
    newSeller,
    setNewSeller,
    newSupplier,
    setNewSupplier,
    editingSeller,
    setEditingSeller,
    sellerName,
    setSellerName,
    addNewSupplier,
    addNewSeller,
    saveSeller,
    deleteSeller,
  };
}
