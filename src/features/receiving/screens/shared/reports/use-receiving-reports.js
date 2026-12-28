import { useSectorFilter } from '@/features/navigation/use-sector-filter.js';
import { useState } from 'react';
import { exportCsv, number } from '../../../domain/receivingWorkflow.js';
import { batchLabel, date, noteLabel, statusOf } from '../../../domain/receivingReports.js';

export function useReceivingReports({ screen, notes, pending, alerts, movements }) {
  const [tab, setTab] = useSectorFilter(
    `receiving.${screen}.tab`,
    screen === 'pending' ? 'pending' : screen === 'history' ? 'all' : 'completed',
  );
  const [period, setPeriod] = useSectorFilter(`receiving.${screen}.period`, 'mes');
  const [supplier, setSupplier] = useSectorFilter(`receiving.${screen}.supplier`, '');
  const [term, setTerm] = useSectorFilter(`receiving.${screen}.term`, '');
  const [exportOpen, setExportOpen] = useState(false);
  const [byProduct, setByProduct] = useState(false);
  const issues = ['issues', 'active', 'excess'].includes(tab);
  const notesById = new Map(notes.map((note) => [note.id, note]));
  const query = term.trim().toLocaleLowerCase('pt-BR');
  const matches = (...fields) => fields.join(' ').toLocaleLowerCase('pt-BR').includes(query);
  const today = new Date();
  const dateMatches = (value) => {
    if (!period || period === 'todos') return true;
    if (!value) return false;
    const dateOnly = String(value).match(/^\d{4}-\d{2}-\d{2}$/)?.[0];
    const candidate = dateOnly ? new Date(`${dateOnly}T00:00:00`) : new Date(value);
    if (Number.isNaN(candidate.getTime())) return false;
    if (period === 'hoje') return candidate.toDateString() === today.toDateString();
    if (period === 'mes') {
      return (
        candidate.getFullYear() === today.getFullYear() && candidate.getMonth() === today.getMonth()
      );
    }
    return true;
  };
  const vendorMatches = (id) => !supplier || id === supplier;
  const completed = notes.filter(
    (note) =>
      note.status === 'received' &&
      vendorMatches(note.supplier_id) &&
      dateMatches(note.inspection?.completed_at) &&
      matches(note.invoice_number, note.access_key, note.supplierName),
  );
  const allocations = (movements || [])
    .filter((row) => {
      const note = notesById.get(row.invoice_id);
      return (
        row.kind !== 'shortage' &&
        note &&
        vendorMatches(note.supplier_id) &&
        dateMatches(row.occurred_at) &&
        matches(
          row.customer_name,
          row.product_name,
          batchLabel(row.batch_sequence),
          noteLabel(note),
          note.supplierName,
        )
      );
    })
    .map((row) => {
      const note = notesById.get(row.invoice_id);
      return {
        ...row,
        note,
        origin: row.kind === 'late' ? 'Recebimento posterior' : 'Conferência original',
      };
    });
  const filteredNotes = notes.filter(
    (note) =>
      vendorMatches(note.supplier_id) &&
      dateMatches(tab === 'completed' ? note.inspection?.completed_at : note.issued_at) &&
      matches(note.invoice_number, note.access_key, note.supplierName) &&
      (tab !== 'completed' || note.status === 'received'),
  );
  const filteredPending = pending.filter(
    (row) =>
      vendorMatches(row.supplier_id) &&
      dateMatches(row.confirmed_at) &&
      matches(
        row.customer_name,
        row.product_name,
        row.supplier_name,
        batchLabel(row.batch_sequence),
      ),
  );
  const filteredAlerts = alerts.filter((row) => {
    const note = notesById.get(row.invoice_id);
    return (
      vendorMatches(note?.supplier_id) &&
      dateMatches(row.created_at) &&
      matches(row.description, row.resolution_notes, note?.invoice_number, note?.supplierName)
    );
  });

  const active = filteredAlerts.filter((r) => r.status === 'open');
  const excess = filteredAlerts.filter((r) => r.occurrence_type === 'excess');
  const visibleAlerts = tab === 'active' ? active : tab === 'excess' ? excess : filteredAlerts;
  const quantityTotals = filteredNotes.reduce(
    (totals, note) => {
      const summary = note.quantitySummary || {};
      totals.fiscal += Number(summary.fiscal || 0);
      totals.physical += Number(summary.physical || 0);
      totals.allocated += Number(summary.allocated || 0);
      return totals;
    },
    { fiscal: 0, physical: 0, allocated: 0 },
  );
  if (movements) quantityTotals.allocated = allocations.reduce((n, r) => n + Number(r.quantity), 0);
  const pendingDemand = filteredPending.reduce(
    (sum, row) => sum + Number(row.pending_quantity || 0),
    0,
  );
  const excessQuantity = excess.reduce(
    (n, r) => n + Math.max(0, r.received_quantity - r.expected_quantity),
    0,
  );

  const titles = byProduct ? ['Produto', 'Cliente'] : ['Cliente', 'Produto'];
  const allocationHeaders = [
    'Data',
    ...titles,
    'Quantidade',
    'Fornecedor',
    'Lote',
    'NF-e',
    'Origem',
  ];
  const allocationRows = allocations.map((row) => [
    date(row.occurred_at),
    ...(byProduct ? [row.product_name, row.customer_name] : [row.customer_name, row.product_name]),
    number.format(row.quantity),
    row.note.supplierName,
    batchLabel(row.batch_sequence),
    noteLabel(row.note),
    row.origin,
  ]);
  function download() {
    const [headers, rows] =
      tab === 'allocations'
        ? [allocationHeaders, allocationRows]
        : tab === 'pending'
          ? [
              ['Prioridade', 'Fornecedor', 'Cliente', 'Produto', 'Saldo', 'Status'],
              filteredPending.map((row) => [
                batchLabel(row.batch_sequence),
                row.supplier_name,
                row.customer_name,
                row.product_name,
                number.format(row.pending_quantity),
                'Pendente',
              ]),
            ]
          : issues
            ? [
                ['Nota fiscal', 'Ocorrência', 'Data', 'Status', 'Resolução'],
                visibleAlerts.map((row) => [
                  notesById.get(row.invoice_id)?.invoice_number,
                  row.description,
                  date(row.created_at),
                  row.status === 'resolved' ? 'Resolvida' : 'Em aberto',
                  row.resolution_notes,
                ]),
              ]
            : [
                [
                  'Nota fiscal',
                  'Fornecedor',
                  'Data',
                  'Chave de acesso',
                  'Status',
                  'Fiscal',
                  'Fisica',
                  'Alocada',
                  'Pendente',
                  'Excesso',
                ],
                filteredNotes.map((note) => [
                  noteLabel(note),
                  note.supplierName,
                  date(note.issued_at),
                  note.access_key,
                  statusOf(note)[0],
                  number.format(note.quantitySummary?.fiscal || 0),
                  number.format(note.quantitySummary?.physical || 0),
                  number.format(note.quantitySummary?.allocated || 0),
                  number.format(
                    Math.max(
                      0,
                      Number(note.quantitySummary?.fiscal || 0) -
                        Number(note.quantitySummary?.allocated || 0),
                    ),
                  ),
                  number.format(
                    Math.max(
                      0,
                      Number(note.quantitySummary?.physical || 0) -
                        Number(note.quantitySummary?.fiscal || 0),
                    ),
                  ),
                ]),
              ];
    const url = URL.createObjectURL(
      new Blob([exportCsv(headers, rows)], { type: 'text/csv;charset=utf-8' }),
    );
    const anchor = document.createElement('a');
    anchor.href = url;
    anchor.download = 'import-laser-conferencia-' + tab + '.csv';
    anchor.click();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
    setExportOpen(false);
  }

  const heading = {
    reports: 'Relatórios de conferência',
    history: 'Histórico de notas',
    pending: 'Pendências',
  }[screen];

  return {
    tab,
    setTab,
    period,
    setPeriod,
    supplier,
    setSupplier,
    term,
    setTerm,
    exportOpen,
    setExportOpen,
    notesById,
    filteredNotes,
    completed,
    visibleAlerts,
    issues,
    allocations,
    allocationHeaders,
    allocationRows,
    byProduct,
    setByProduct,
    filteredPending,
    filteredAlerts,
    quantityTotals,
    pendingDemand,
    excessQuantity,
    download,
    heading,
  };
}
