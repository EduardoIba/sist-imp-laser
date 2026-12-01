import { useEffect, useState } from 'react';

export function useSellerRequests(api, companyId) {
  const [suppliers, setSuppliers] = useState([]);
  const [requests, setRequests] = useState([]);
  const [customerName, setCustomerName] = useState('');
  const [description, setDescription] = useState('');
  const [quantity, setQuantity] = useState('1');
  const [supplierId, setSupplierId] = useState('');
  const [editingId, setEditingId] = useState('');
  const [editingUnassigned, setEditingUnassigned] = useState(false);
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);

  async function load() {
    const [vendors, rows] = await Promise.all([
      api.select('suppliers', {
        select: 'id,legal_name,trade_name',
        is_active: 'eq.true',
        order: 'legal_name',
      }),
      api.rpc('seller_request_list', { target_company: companyId }),
    ]);
    setSuppliers(vendors);
    setRequests(rows);
  }

  useEffect(() => {
    load().catch((failure) => setError(failure.message));
  }, [api, companyId]);

  async function create(event) {
    event.preventDefault();
    setBusy(true);
    setError('');
    try {
      await api.rpc('create_or_update_seller_request', {
        target_company: companyId,
        request_data: {
          supplierId: supplierId || null,
          id: editingId || null,
          customerName,
          description,
          quantity: Number(quantity),
        },
      });
      setCustomerName('');
      setDescription('');
      setQuantity('1');
      setSupplierId('');
      setEditingId('');
      setEditingUnassigned(false);
      await load();
    } catch (failure) {
      setError(failure.message);
    } finally {
      setBusy(false);
    }
  }

  async function cancel(id) {
    setBusy(true);
    setError('');
    try {
      await api.rpc('cancel_seller_request', { target: id });
      await load();
    } catch (failure) {
      setError(failure.message);
    } finally {
      setBusy(false);
    }
  }

  function edit(row) {
    setEditingId(row.id);
    setEditingUnassigned(!row.supplier_id);
    setCustomerName(row.customer_name);
    setDescription(row.description);
    setQuantity(String(row.quantity));
    setSupplierId(row.supplier_id || '');
    window.scrollTo({ top: 0, behavior: 'smooth' });
  }

  function resetForm() {
    setCustomerName('');
    setDescription('');
    setQuantity('1');
    setSupplierId('');
    setEditingId('');
    setEditingUnassigned(false);
  }

  return {
    suppliers,
    requests,
    customerName,
    setCustomerName,
    description,
    setDescription,
    quantity,
    setQuantity,
    supplierId,
    setSupplierId,
    editingId,
    editingUnassigned,
    error,
    busy,
    create,
    cancel,
    edit,
    resetForm,
  };
}
