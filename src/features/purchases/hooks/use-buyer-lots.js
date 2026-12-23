import { latestLoad, submitPurchase } from '../domain/companyPurchase.js';
import { toast } from 'sonner';
import { useEffect, useMemo, useRef, useState } from 'react';

export function useBuyerLots(api, companyId) {
  const [requests, setRequests] = useState([]);
  const [suppliers, setSuppliers] = useState([]);
  const [classifications, setClassifications] = useState({});
  const [feedback, setFeedback] = useState('');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const [loading, setLoading] = useState(true);

  const latest = useMemo(latestLoad, []);
  const lock = useRef(false);
  const [stale, setStale] = useState(false);
  async function load() {
    const current = latest();
    try {
      const [rows, vendors] = await Promise.all([
        api.rpc('seller_request_details', { target_company: companyId }),
        api.select('suppliers', {
          select: 'id,legal_name,trade_name',
          is_active: 'eq.true',
          order: 'legal_name',
        }),
      ]);
      if (!current()) return;
      if (!Array.isArray(rows) || !Array.isArray(vendors)) throw Error('Resposta incompleta');
      setRequests(rows);
      setSuppliers(vendors);
      setStale(false);
    } catch (e) {
      if (current()) throw e;
    }
  }

  useEffect(() => {
    setLoading(true);
    load()
      .catch((failure) => setError(failure.message))
      .finally(() => setLoading(false));
    return () => {
      latest();
    };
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

  function reportClassification(count, supplierId) {
    const supplier = suppliers.find((item) => item.id === supplierId);
    const name = supplier?.trade_name || supplier?.legal_name || 'fornecedor selecionado';
    const message =
      count === 1
        ? `1 item classificado para ${name}. Agora aparece em Lotes de compra.`
        : `${count} itens classificados para ${name}. Agora aparecem em Lotes de compra.`;
    setFeedback(message);
    toast.success(message);
  }
  async function classify(row) {
    const supplierId = classification(row);
    setFeedback('');
    const done = await runMutation(() =>
      api.rpc('classify_seller_request', { target: row.id, target_supplier: supplierId }),
    );
    if (done) reportClassification(1, supplierId);
    return done;
  }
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
      reportClassification(result.classified_count, supplierId);
      return true;
    } catch (failure) {
      setError(failure.message);
      return false;
    } finally {
      setBusy(false);
    }
  }

  const close = (batchId) => runMutation(() => api.rpc('close_purchase_lot', { target: batchId }));
  async function registerPurchase(payload) {
    if (lock.current || stale) return;
    setBusy(true);
    setError('');
    setFeedback('');
    try {
      const result = await submitPurchase(
        lock,
        () =>
          api.rpc(
            payload.lines
              ? 'record_lot_purchases'
              : payload.reservation
                ? 'record_reserved_purchase'
                : 'record_company_purchase',
            payload,
          ),
        load,
      );
      if (result.saved) {
        setFeedback(result.message);
        toast.success(result.message);
        if (result.stale) setStale(true);
      } else toast.error(result.error);
      return result;
    } finally {
      setBusy(false);
    }
  }
  async function cancelReservation(reservation, balance, reason) {
    if (lock.current || busy || stale) return;
    lock.current = true;
    setBusy(true);
    setFeedback('');
    setError('');
    try {
      const released = await api.rpc('cancel_purchase_reservation', {
        target_company: companyId,
        reservation,
        expected_balance: balance,
        reason_text: reason,
      });
      setFeedback('Reserva cancelada. Saldo liberado: ' + released + '.');
    } catch (failure) {
      setError(failure.message + ' Confira a reserva atualizada antes de tentar novamente.');
    } finally {
      try {
        await load();
      } catch {
        setStale(true);
      }
      lock.current = false;
      setBusy(false);
    }
  }
  const groups = useMemo(() => {
    const grouped = new Map();
    requests
      .flatMap((row) => [
        row,
        ...(row.reservations ?? []).map(
          ({
            id,
            cancelled_quantity,
            original_quantity,
            quantity,
            purchased_quantity,
            batch_id,
            batch_sequence,
            batch_status,
            supplier_id,
            supplier_name,
            price,
          }) => ({
            ...row,
            reservation: id,
            cancelled_quantity,
            original_quantity,
            quantity,
            purchased_quantity,
            batch_id,
            batch_sequence,
            batch_status,
            supplier_id,
            supplier_name,
            reservations: [],
            reservation_price: price,
            origin: row.batch_sequence,
          }),
        ),
      ])
      .forEach((row) => {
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
    stale,
    followup: (payload) => runMutation(() => api.rpc('purchase_followup', payload)),
    registerPurchase,
    cancelReservation,
  };
}
