import { useEffect, useRef, useState } from 'react';
import { readPages, selectAll } from './pagination.js';

export function useReceivingData({ api, company }) {
  const apiRef = useRef(api);
  apiRef.current = api;
  const [data, setData] = useState({
    notes: [],
    products: [],
    suppliers: [],
    alerts: [],
    pending: [],
    movements: [],
  });
  const [busy, setBusy] = useState(false);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [feedback, setFeedback] = useState('');
  const running = useRef(false);

  async function loadLists() {
    const current = apiRef.current;
    const [
      notes,
      products,
      suppliers,
      alerts,
      inspections,
      pending,
      fiscalLines,
      physicalLines,
      allocations,
      movements,
    ] = await Promise.all([
      selectAll(current, 'invoices', { order: 'created_at.desc,id' }),
      selectAll(current, 'products', {
        select: 'id,internal_code,name,unit,package_quantity',
        is_active: 'eq.true',
        order: 'name,id',
      }),
      selectAll(current, 'suppliers', {
        select: 'id,legal_name,trade_name,cnpj,is_active',
        order: 'legal_name,id',
      }),
      selectAll(current, 'occurrences', {
        select:
          'id,invoice_id,invoice_item_id,occurrence_type,expected_quantity,received_quantity,description,status,resolution_notes,created_at',
        order: 'created_at.desc,id',
      }),
      selectAll(current, 'receiving_inspections', {
        select: 'invoice_id,status,inspector_id,completed_at',
        order: 'invoice_id',
      }),
      readPages((page) =>
        current.rpc(
          'receiving_details',
          { target_company: company.company_id },
          { ...page, order: 'batch_sequence,created_at,request_id,supplier_id' },
        ),
      ),
      selectAll(current, 'invoice_items', { select: 'invoice_id,invoiced_quantity' }),
      selectAll(current, 'inspection_items', { select: 'invoice_id,received_quantity' }),
      selectAll(current, 'allocations', {
        select: 'allocated_quantity,inspection_items!inner(invoice_id)',
      }),
      readPages((page) =>
        current.rpc(
          'receiving_movements',
          { target_company: company.company_id },
          { ...page, order: 'occurred_at.desc,event_id,request_id' },
        ),
      ).catch(() => null),
    ]);
    const bySupplier = new Map(suppliers.map((row) => [row.id, row.trade_name || row.legal_name]));
    const byInspection = new Map(inspections.map((row) => [row.invoice_id, row]));
    const summaries = new Map(
      notes.map((row) => [row.id, { fiscal: 0, physical: 0, allocated: 0 }]),
    );
    fiscalLines.forEach((row) => {
      summaries.get(row.invoice_id).fiscal += Number(row.invoiced_quantity || 0);
    });
    physicalLines.forEach((row) => {
      summaries.get(row.invoice_id).physical += Number(row.received_quantity || 0);
    });
    allocations.forEach((row) => {
      const invoiceId = row.inspection_items?.invoice_id;
      if (summaries.has(invoiceId)) {
        summaries.get(invoiceId).allocated += Number(row.allocated_quantity || 0);
      }
    });
    const next = {
      movements,
      products,
      suppliers,
      alerts,
      pending,
      notes: notes.map((note) => ({
        ...note,
        supplierName: bySupplier.get(note.supplier_id) || note.issuer_cnpj,
        inspection: byInspection.get(note.id),
        quantitySummary: summaries.get(note.id),
      })),
    };
    setData(next);
    return next;
  }

  useEffect(() => {
    loadLists()
      .catch((failure) => setError(failure.message))
      .finally(() => setLoading(false));
  }, [company.company_id]);

  async function run(action) {
    if (running.current) return;
    running.current = true;
    setBusy(true);
    setError('');
    setFeedback('');
    try {
      await action();
    } catch (failure) {
      setError(failure.message);
    } finally {
      running.current = false;
      setBusy(false);
    }
  }

  return {
    data,
    setData,
    busy,
    loading,
    error,
    setError,
    feedback,
    setFeedback,
    run,
    loadLists,
  };
}
