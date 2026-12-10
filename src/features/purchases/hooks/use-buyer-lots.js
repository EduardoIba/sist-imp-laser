import { useEffect, useMemo, useState } from 'react';

export function useBuyerLots(api, companyId) {
  const [requests, setRequests] = useState([]);
  const [suppliers, setSuppliers] = useState([]);
  const [classifications, setClassifications] = useState({});
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const [loading, setLoading] = useState(true);

  async function load() {
    const [rows, vendors] = await Promise.all([
      api.rpc('seller_request_details', { target_company: companyId }),
      api.select('suppliers', {
        select: 'id,legal_name,trade_name',
        is_active: 'eq.true',
        order: 'legal_name',
      }),
    ]);
    setRequests(rows);
    setSuppliers(vendors);
  }

  useEffect(() => {
    setLoading(true);
    load()
      .catch((failure) => setError(failure.message))
      .finally(() => setLoading(false));
  }, [api, companyId]);

  async function runMutation(action) {
    setBusy(true);
    setError('');
    try {
      await action();
      await load();
      return true;
    } catch (failure) {
      setError(failure.message);
      return false;
    } finally {
      setBusy(false);
    }
  }

  const classification = (row) =>
    classifications[row.id] ||
    row.supplier_id ||
    suppliers.find((supplier) => supplier.id === row.suggested_supplier_id)?.id ||
    '';

  const classify = (row) =>
    runMutation(() =>
      api.rpc('classify_seller_request', {
        target: row.id,
        target_supplier: classification(row),
      }),
    );

  const close = (batchId) => runMutation(() => api.rpc('close_purchase_lot', { target: batchId }));
  const registerPurchase = (row, quantity, price, operationId) =>
    runMutation(() =>
      api.rpc('record_company_purchase', {
        target: row.id,
        purchased_quantity: quantity,
        paid_unit_price: price,
        operation_id: operationId,
      }),
    );

  const groups = useMemo(() => {
    const grouped = new Map();
    requests.forEach((row) => {
      const key = row.batch_id || `unassigned-${row.submission_id || row.id}`;
      if (!grouped.has(key))
        grouped.set(key, {
          batchId: row.batch_id,
          status: row.batch_status,
          supplier: row.supplier_name,
          rows: [],
        });
      grouped.get(key).rows.push(row);
    });
    return [...grouped.values()];
  }, [requests]);

  return {
    requests,
    suppliers,
    classifications,
    classification,
    setClassifications,
    error,
    loading,
    busy,
    groups,
    classify,
    close,
    registerPurchase,
  };
}
