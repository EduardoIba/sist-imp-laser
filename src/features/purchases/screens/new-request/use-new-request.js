import { useState } from 'react';
import { reconcilePurchaseEdit } from '@/features/purchases/domain/purchaseLedger.js';
import {
  prepareStatus,
  statusForQuantity,
  validateRequest,
} from '@/features/purchases/domain/purchases.js';
import {
  commitImport,
  localDate,
  requestBatchId,
  saveManualRequest,
} from '@/features/purchases/domain/whatsapp.js';

const uid = () => globalThis.crypto?.randomUUID?.() || `${Date.now()}-${Math.random()}`;

export function useNewRequest({
  db,
  updateRecords,
  notify,
  setTab,
  setActiveBatchId,
  setRequestsView,
  setSelectedIds,
  setOrderGroups,
  setPeriod,
  setSupplier,
  setFilter,
}) {
  const [editing, setEditing] = useState(null);
  const [form, setForm] = useState(() => empty(db));
  const individualPurchaseLocked =
    (form.purchaseEntries || []).filter((entry) => !entry.voidedAt).length > 1 &&
    !form.editingPurchaseEntryId;

  async function persistImport(batch) {
    const next = commitImport(db, batch);
    if (!(await updateRecords(next))) throw new Error('Importação não salva.');
    setActiveBatchId(batch.id);
    setRequestsView('current');
    setSelectedIds([]);
    setOrderGroups(null);
    setPeriod('todos');
    setSupplier('Todos');
    setFilter('');
    setTab('Solicitações');
    notify('Importação salva com sucesso.');
  }

  async function persistRules(rules) {
    if (!(await updateRecords({ ...db, whatsappRules: rules })))
      throw new Error('Regras não salvas.');
  }

  async function save(event) {
    event.preventDefault();
    try {
      const validated = validateRequest(form);
      const item = reconcilePurchaseEdit(
        db.requests.find((row) => row.id === editing),
        { ...validated, id: editing || uid(), updatedAt: new Date().toISOString() },
        form.editingPurchaseEntryId,
      );
      const next = editing
        ? {
            ...db,
            activeBatchId: requestBatchId(item),
            requests: db.requests.map((row) => (row.id === editing ? item : row)),
          }
        : saveManualRequest(db, item);
      if (!(await updateRecords(next))) return;
      setActiveBatchId(editing ? requestBatchId(item) : next.activeBatchId);
      setRequestsView('current');
      setPeriod('todos');
      setSupplier('Todos');
      setFilter('');
      setSelectedIds([]);
      setEditing(null);
      setForm(empty(db));
      setTab('Solicitações');
      notify('Registro salvo com sucesso.');
    } catch (error) {
      notify(error.message);
    }
  }

  function edit(row) {
    const source = row.sourceRequestId
      ? db.requests.find((request) => request.id === row.sourceRequestId)
      : row;
    if (!source) return;
    setForm(
      row.sourceRequestId
        ? {
            ...source,
            purchasedQty: row.purchasedQty,
            unitCost: row.unitCost,
            purchaseDate: row.purchaseDate,
            editingPurchaseEntryId: row.editingPurchaseEntryId,
          }
        : { ...row },
    );
    setEditing(source.id);
    setTab('Nova solicitação');
  }

  return {
    editing,
    setEditing,
    form,
    setForm,
    empty: () => empty(db),
    individualPurchaseLocked,
    persistImport,
    persistRules,
    save,
    edit,
    prepareStatus,
    statusForQuantity,
  };
}

function empty(db) {
  return {
    seller: db.sellers[0] || '',
    client: '',
    sku: '',
    quantity: '1',
    supplier: '',
    unitCost: '',
    referenceUnitPrice: '',
    purchasedQty: '',
    date: localDate(),
    purchaseDate: localDate(),
    status: 'Pendente',
    orderStatus: 'waiting',
    notes: '',
  };
}
