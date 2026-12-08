import { useState } from 'react';
import { useConfirm } from '@/components/ui/confirm-provider.jsx';
import { addSupplier, removeSupplier, renameSupplier } from '@/shared/data/catalogs.js';
import { addSeller, removeSeller, renameSeller } from '@/shared/data/sellers.js';

export function useSettings({
  db,
  updateRecords,
  notify,
  editing,
  form,
  setForm,
  selectedSupplier,
  setSupplier,
}) {
  const confirmAction = useConfirm();
  const [catalogDialog, setCatalogDialog] = useState(null);
  const [catalogName, setCatalogName] = useState('');

  function openAdd(type) {
    setCatalogName('');
    setCatalogDialog({ type, mode: 'add', previous: null });
  }

  function openEdit(type, name) {
    setCatalogName(name);
    setCatalogDialog({ type, mode: 'edit', previous: name });
  }

  function closeDialog() {
    setCatalogDialog(null);
    setCatalogName('');
  }

  async function saveCatalogEntry(event) {
    event.preventDefault();
    if (!catalogDialog) return;

    const { type, mode, previous } = catalogDialog;
    const name = catalogName.trim().replace(/\s+/g, ' ');
    try {
      const next =
        type === 'supplier'
          ? mode === 'add'
            ? addSupplier(db, catalogName)
            : renameSupplier(db, previous, catalogName)
          : mode === 'add'
            ? addSeller(db, catalogName)
            : renameSeller(db, previous, catalogName);

      if (!(await updateRecords(next))) return;
      if (mode === 'edit' && type === 'supplier') {
        if (form.supplier === previous)
          setForm((current) => ({ ...current, supplier: name }));
        if (selectedSupplier === previous) setSupplier(name);
      }
      if (mode === 'edit' && type === 'seller')
        setForm((current) => ({ ...current, seller: current.seller === previous ? name : current.seller }));

      closeDialog();
      notify(
        `${type === 'supplier' ? 'Fornecedor' : 'Vendedor'} ${mode === 'add' ? 'adicionado' : 'atualizado'} com sucesso.`,
      );
    } catch (error) {
      notify(error.message);
    }
  }

  async function deleteCatalogEntry(type, name) {
    const label = type === 'supplier' ? 'fornecedor' : 'vendedor';
    const confirm = await confirmAction(
      `Excluir ${label} “${name}” do cadastro? Solicitações e compras anteriores serão preservadas.`,
    );
    if (!confirm) return;

    try {
      const next = type === 'supplier' ? removeSupplier(db, name) : removeSeller(db, name);
      if (!(await updateRecords(next))) return;
      if (type === 'supplier') {
        if (form.supplier === name) setForm((current) => ({ ...current, supplier: '' }));
        if (selectedSupplier === name) setSupplier('Todos');
      } else if (!editing && form.seller === name) {
        setForm((current) => ({ ...current, seller: next.sellers[0] || '' }));
      }
      notify(`${label[0].toUpperCase()}${label.slice(1)} excluído do cadastro. Histórico preservado.`);
    } catch (error) {
      notify(error.message);
    }
  }

  return {
    catalogDialog,
    catalogName,
    setCatalogName,
    openAdd,
    openEdit,
    closeDialog,
    saveCatalogEntry,
    deleteCatalogEntry,
  };
}
