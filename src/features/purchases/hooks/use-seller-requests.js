import { useEffect, useState } from 'react';
import {
  assignSuggestedSupplier,
  editableSellerItem,
  parseLegacySellerDraft,
  parseSellerItems,
} from '../domain/sellerSubmissions.js';

const draft = (item = {}) => ({
  key: item.id || globalThis.crypto?.randomUUID?.() || String(Math.random()),
  id: item.id,
  quantity: item.quantity ?? '1',
  description: item.description ?? '',
  unitPrice: item.quoted_unit_price ?? item.unitPrice ?? '',
  suggestedSupplierId: item.suggested_supplier_id ?? item.suggestedSupplierId ?? '',
  supplierName: item.suggested_supplier_name,
});

async function loadRequests(api, companyId) {
  const rows = [];
  const limit = 200;
  for (let offset = 0; ; offset += limit) {
    const page = await api.rpc(
      'seller_request_details',
      { target_company: companyId },
      { limit, offset },
    );
    rows.push(...page);
    if (page.length < limit) return rows;
  }
}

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
  const [legacyPaste, setLegacyPaste] = useState('');
  const [legacyError, setLegacyError] = useState('');
  const [selected, setSelected] = useState(() => new Set());
  const [error, setError] = useState('');
  const [feedback, setFeedback] = useState('');
  const [loading, setLoading] = useState(true);
  const [loaded, setLoaded] = useState(false);
  const [busy, setBusy] = useState(false);

  async function refresh() {
    setRequests(await loadRequests(api, companyId));
  }

  useEffect(() => {
    let active = true;
    setLoading(true);
    Promise.all([
      api.rpc('list_seller_suppliers', { target_company: companyId }),
      loadRequests(api, companyId),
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
    setLegacyPaste('');
    setLegacyError('');
    setSelected(new Set());
  }

  function appendItem() {
    const item = draft();
    setItems((current) => [...current, item]);
    return item.key;
  }

  function appendParsed(parsed) {
    setItems((current) => [
      ...current.filter(
        (row) =>
          row.id ||
          row.description ||
          row.unitPrice ||
          row.suggestedSupplierId ||
          String(row.quantity) !== '1',
      ),
      ...parsed.map(draft),
    ]);
  }

  function addItems() {
    const parsed = parseSellerItems(paste);
    if (!parsed.items.length && !parsed.rejected.length) {
      setPasteError('Cole pelo menos uma linha de produto.');
      return;
    }
    if (parsed.items.length) appendParsed(parsed.items);
    setPaste(parsed.rejected.join('\n'));
    setPasteError(
      parsed.rejected.length
        ? `${parsed.rejected.length} linha(s) para corrigir. Exemplo: 5 toner 435 R$25,30.`
        : '',
    );
  }

  function importLegacy() {
    try {
      const parsed = parseLegacySellerDraft(legacyPaste, suppliers, sellerName, customerName);
      setCustomerName(parsed.customer);
      appendParsed(parsed.items);
      setLegacyPaste('');
      setLegacyError('');
      setFeedback('Produtos importados. Confira os dados antes de cadastrar.');
    } catch (failure) {
      setLegacyError(failure.message);
    }
  }

  function toggleSelection(key) {
    setSelected((current) => {
      const next = new Set(current);
      if (next.has(key)) next.delete(key);
      else next.add(key);
      return next;
    });
  }

  function applySupplier(id, all) {
    if (!suppliers.some((supplier) => supplier.id === id)) return;
    setItems((current) => assignSuggestedSupplier(current, id, all ? null : selected));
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
    setLegacyPaste('');
    setLegacyError('');
    setSelected(new Set());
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
      try {
        await refresh();
      } catch {
        setError('Alteração salva. Reabra o histórico para atualizar os dados.');
      }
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
    if (legacyPaste.trim()) {
      setLegacyError('Importe ou limpe a mensagem legada antes de salvar.');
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

  function cancelGroup(id) {
    return run(async () => {
      await api.rpc('cancel_seller_submission', { target_company: companyId, submission: id });
      if (editing?.id === id) resetForm();
    }, 'Solicitação cancelada.');
  }
  function cancel(id) {
    return run(async () => {
      await api.rpc('cancel_seller_request', { target: id, target_company: companyId });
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
    appendItem,
    selected,
    toggleSelection,
    applySupplier,
    updateItem: (key, changes) =>
      setItems((current) => current.map((row) => (row.key === key ? { ...row, ...changes } : row))),
    removeItem,
    addItems,
    paste,
    setPaste,
    pasteError,
    legacyPaste,
    setLegacyPaste,
    legacyError,
    importLegacy,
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
    cancelGroup,
  };
}

function requestError(error) {
  if (error.status === 401) return 'Sua sessão expirou. Saia e entre novamente.';
  if (error.status === 403) return 'Seu perfil não tem permissão para esta operação.';
  if (error instanceof TypeError || error.status >= 500)
    return 'Não foi possível comunicar com o sistema. Tente novamente.';
  return error.message;
}
