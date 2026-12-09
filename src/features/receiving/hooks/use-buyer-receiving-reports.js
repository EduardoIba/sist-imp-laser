import { useEffect, useState } from 'react';

async function readPages(fetchPage) {
  const rows = [];
  for (let offset = 0; ; offset += 500) {
    const page = await fetchPage({ limit: 500, offset });
    rows.push(...page);
    if (page.length < 500) return rows;
  }
}

const selectAll = (api, table, query) =>
  readPages((page) => api.select(table, { ...query, ...page }));

export function useBuyerReceivingReports(api, companyId) {
  const [data, setData] = useState({ notes: [], pending: [], alerts: [], suppliers: [] });
  const [error, setError] = useState('');

  async function load() {
    const [
      notes,
      pending,
      alerts,
      suppliers,
      inspections,
      fiscalLines,
      physicalLines,
      allocations,
    ] = await Promise.all([
      selectAll(api, 'invoices', { order: 'created_at.desc,id' }),
      readPages((page) =>
        api.rpc('receiving_pending_requests', { target_company: companyId }, page),
      ),
      selectAll(api, 'occurrences', { order: 'created_at.desc,id' }),
      selectAll(api, 'suppliers', { select: 'id,legal_name,trade_name', order: 'legal_name,id' }),
      selectAll(api, 'receiving_inspections', {
        select: 'invoice_id,status,inspector_id,completed_at',
      }),
      selectAll(api, 'invoice_items', { select: 'invoice_id,invoiced_quantity' }),
      selectAll(api, 'inspection_items', { select: 'invoice_id,received_quantity' }),
      selectAll(api, 'allocations', {
        select: 'allocated_quantity,inspection_items!inner(invoice_id)',
      }),
    ]);
    const names = new Map(suppliers.map((row) => [row.id, row.trade_name || row.legal_name]));
    const inspectionsByInvoice = new Map(inspections.map((row) => [row.invoice_id, row]));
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
    setData({
      pending,
      alerts,
      suppliers,
      notes: notes.map((row) => ({
        ...row,
        supplierName: names.get(row.supplier_id) || row.issuer_cnpj,
        inspection: inspectionsByInvoice.get(row.id),
        quantitySummary: summaries.get(row.id),
      })),
    });
  }

  useEffect(() => {
    load().catch((failure) => setError(failure.message));
  }, [api, companyId]);

  async function resolve(target, justification) {
    setError('');
    try {
      await api.rpc('resolve_occurrence', { target, justification });
      await load();
    } catch (failure) {
      setError(failure.message);
    }
  }

  return { data, error, resolve };
}
