import { useEffect, useMemo, useState } from 'react';

export function useBuyerLots(api, companyId) {
  const [requests, setRequests] = useState([]);
  const [suppliers, setSuppliers] = useState([]);
  const [classifications, setClassifications] = useState({});
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);

  async function load() {
    const [rows, vendors] = await Promise.all([
      api.rpc('seller_request_list', { target_company: companyId }),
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
    load().catch((failure) => setError(failure.message));
  }, [api, companyId]);

  async function runMutation(action) {
    setBusy(true);
    setError('');
    try {
      await action();
      await load();
    } catch (failure) {
      setError(failure.message);
    } finally {
      setBusy(false);
    }
  }

  const classify = (row) =>
    runMutation(() =>
      api.rpc('classify_seller_request', {
        target: row.id,
        target_supplier: classifications[row.id],
      }),
    );

  const close = (batchId) => runMutation(() => api.rpc('close_purchase_lot', { target: batchId }));

  const groups = useMemo(() => {
    const grouped = new Map();
    requests.forEach((row) => {
      const key = row.batch_id || `unassigned-${row.id}`;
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
    setClassifications,
    error,
    busy,
    groups,
    classify,
    close,
  };
}
