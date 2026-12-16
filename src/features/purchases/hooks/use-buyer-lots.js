import { useEffect, useMemo, useState } from 'react';

export function useBuyerLots(api, companyId) {
  const [requests, setRequests] = useState([]);
  const [suppliers, setSuppliers] = useState([]);
  const [classifications, setClassifications] = useState({});
  const [feedback, setFeedback] = useState('');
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

  async function classifyMany(ids, supplierId) {
    setBusy(true);
    setError('');
    setFeedback('');
    try {
      const result = await api.rpc('classify_seller_requests', {
        targets: ids,
        target_supplier: supplierId,
      });
      await load();
      const supplier = suppliers.find((item) => item.id === supplierId);
      const name = supplier?.trade_name || supplier?.legal_name || 'fornecedor selecionado';
      setFeedback(
        `${result.classified_count} ${result.classified_count === 1 ? 'item classificado' : 'itens classificados'} para ${name}. Agora aparecem em Lotes de compra.`,
      );
      return true;
    } catch (failure) {
      setError(failure.message);
      return false;
    } finally {
      setBusy(false);
    }
  }

  const close = (batchId) => runMutation(() => api.rpc('close_purchase_lot', { target: batchId }));
  async function registerPurchase(row, quantity, price, operationId) {
    const saved = await runMutation(() =>
      api.rpc('record_company_purchase', {
        target: row.id,
        purchased_quantity: quantity,
        paid_unit_price: price,
        operation_id: operationId,
      }),
    );
    if (saved) setFeedback('Compra efetiva registrada. Saldos e histórico foram atualizados.');
    return saved;
  }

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
    feedback,
    loading,
    busy,
    groups,
    classify,
    classifyMany,
    close,
    registerPurchase,
  };
}
