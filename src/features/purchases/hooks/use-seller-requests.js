import { useEffect, useState } from 'react';
import { editableSellerItem, parseSellerItems } from '../domain/sellerSubmissions.js';

const draft = (item = {}) => ({
  key: item.id || globalThis.crypto?.randomUUID?.() || String(Math.random()),
  id: item.id,
  quantity: item.quantity ?? '1',
  description: item.description ?? '',
  unitPrice: item.quoted_unit_price ?? item.unitPrice ?? '',
  suggestedSupplierId: item.suggested_supplier_id ?? item.suggestedSupplierId ?? '',
  supplierName: item.suggested_supplier_name,
});

export function useSellerRequests(api, companyId, userId) {
  const [sellerName, setSellerName] = useState('');
  const [suppliers, setSuppliers] = useState([]);
  const [requests, setRequests] = useState([]);
  const [customerName, setCustomerName] = useState('');
  const [items, setItems] = useState(() => [draft()]);
  const [removed, setRemoved] = useState([]);
  const [editing, setEditing] = useState(null);
  const [paste, setPaste] = useState('');
  const [pasteError, setPasteError] = useState('');
  const [error, setError] = useState('');
  const [feedback, setFeedback] = useState('');
  const [loading, setLoading] = useState(true);
  const [loaded, setLoaded] = useState(false);
  const [busy, setBusy] = useState(false);

  async function refresh() {
    setRequests(await api.rpc('seller_request_details', { target_company: companyId }));
  }

  useEffect(() => {
    let active = true;
    setLoading(true);
    Promise.all([
      api.rpc('list_seller_suppliers', { target_company: companyId }),
      api.rpc('seller_request_details', { target_company: companyId }),
      userId
        ? api.select('user_profiles', { id: 'eq.' + userId, select: 'full_name', limit: 1 })
        : [],
    ])
      .then(([vendors, rows, profiles]) => {
        if (!active) return;
        setSuppliers(vendors);
        setRequests(rows);
        setSellerName(profiles[0]?.full_name?.trim() || '');
        setLoaded(true);
      })
      .catch((failure) => {
        if (active) setError(requestError(failure));
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [api, companyId, userId]);

  function resetForm() {
    setCustomerName('');
    setItems([draft()]);
    setRemoved([]);
    setEditing(null);
    setPaste('');
    setPasteError('');
  }

  function addItems() {
    const parsed = parseSellerItems(paste);
    if (!parsed.items.length && !parsed.rejected.length) {
      setPasteError('Cole pelo menos uma linha de produto.');
      return;
    }
    if (parsed.items.length)
      setItems((current) => [
        ...current.filter(
          (row) => row.id || row.description || row.unitPrice || row.suggestedSupplierId,
        ),
        ...parsed.items.map(draft),
      ]);
    setPaste(parsed.rejected.join('\n'));
    setPasteError(
      parsed.rejected.length
        ? `${parsed.rejected.length} linha(s) para corrigir. Exemplo: 5 toner 435 R$25,30.`
        : '',
    );
  }

  function removeItem(item) {
    if (item.id) setRemoved((current) => [...current, item.id]);
    setItems((current) => current.filter((row) => row.key !== item.key));
  }

  function edit(group) {
    const editable = group.rows.filter(editableSellerItem);
    if (!editable.length) return;
    setEditing(group);
    setCustomerName(group.customer);
    setItems(editable.map(draft));
    setRemoved([]);
    setPaste('');
    setPasteError('');
    setFeedback('');
    setError('');
    window.scrollTo({ top: 0, behavior: 'smooth' });
  }

  async function run(action, success) {
    setBusy(true);
    setError('');
    setFeedback('');
    try {
      await action();
      setFeedback(success);
      await refresh();
    } catch (failure) {
      setError(requestError(failure));
    } finally {
      setBusy(false);
    }
  }

  const legacy = editing?.rows[0] && !editing.rows[0].submission_id;

  function create(event) {
    event.preventDefault();
    if (paste.trim()) {
      setPasteError('Revise ou limpe as linhas da entrada rápida antes de salvar.');
      return;
    }
    if (!items.length || items.length > 100) {
      setError('Informe de 1 a 100 produtos.');
      return;
    }
    return run(
      async () => {
        if (legacy) {
          const [item] = items;
          const original = editing.rows[0];
          await api.rpc('create_or_update_seller_request', {
            target_company: companyId,
            request_data: {
              id: original.id,
              customerId: customerName.trim() === editing.customer ? original.customer_id : null,
              customerName,
              description: item.description,
              quantity: Number(item.quantity),
              supplierId: original.supplier_id,
            },
          });
        } else {
          await api.rpc('save_seller_submission', {
            target_company: companyId,
            submission: editing?.id ?? null,
            customer_name: customerName,
            items: items.map(({ id, description, quantity, unitPrice, suggestedSupplierId }) => ({
              id,
              description,
              quantity: Number(quantity),
              unitPrice: Number(String(unitPrice).replace(',', '.')),
              suggestedSupplierId,
            })),
            removed,
          });
        }
        resetForm();
      },
      editing ? 'Alterações salvas.' : 'Solicitação cadastrada.',
    );
  }

  function cancel(id) {
    return run(async () => {
      await api.rpc('cancel_seller_request', { target: id });
      if (items.some((item) => item.id === id)) resetForm();
    }, 'Produto cancelado.');
  }

  return {
    sellerName,
    suppliers,
    requests,
    customerName,
    setCustomerName,
    items,
    appendItem: () => setItems((current) => [...current, draft()]),
    updateItem: (key, changes) =>
      setItems((current) => current.map((row) => (row.key === key ? { ...row, ...changes } : row))),
    removeItem,
    addItems,
    paste,
    setPaste,
    pasteError,
    editing,
    legacy,
    resetForm,
    edit,
    error,
    feedback,
    loading,
    loaded,
    busy,
    create,
    cancel,
  };
}

function requestError(error) {
  if (error.status === 401) return 'Sua sessão expirou. Saia e entre novamente.';
  if (error.status === 403) return 'Seu perfil não tem permissão para esta operação.';
  if (error instanceof TypeError || error.status >= 500)
    return 'Não foi possível comunicar com o sistema. Tente novamente.';
  return error.message;
}
