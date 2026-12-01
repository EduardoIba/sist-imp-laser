import { Button } from '@/components/ui/button.jsx';
import { Input } from '@/components/ui/input.jsx';
import { SelectField } from '@/components/ui/select-field.jsx';
import React from 'react';
import { Download, FileSpreadsheet, Search } from 'lucide-react';
import { number } from '../../../domain/receivingWorkflow.js';
import { batchLabel, date, noteLabel, statusOf } from '../../../domain/receivingReports.js';
import { useReceivingReports } from './use-receiving-reports.js';

export { batchLabel, noteLabel };
export function Badge({ tone = 'blue', children }) {
  return <span className={'rx-badge rx-' + tone}>{children}</span>;
}

export function Stat({ label, value }) {
  return (
    <article className="rx-stat">
      <span>{label}</span>
      <strong>{value}</strong>
    </article>
  );
}

export function NoteTable({ notes, open, busy, readOnly = false }) {
  return (
    <div className="rx-table-wrap">
      <table className="rx-table">
        <thead>
          <tr>
            <th>Nota fiscal</th>
            <th>Fornecedor</th>
            <th>Emissão</th>
            <th>Chave de acesso</th>
            <th>Status</th>
            {!readOnly && <th aria-label="Ações" />}
          </tr>
        </thead>
        <tbody>
          {notes.map((note) => {
            const [status, tone] = statusOf(note);
            return (
              <tr key={note.id}>
                <td>
                  <strong>{noteLabel(note)}</strong>
                  {note.quantitySummary && (
                    <small>
                      Fiscal {number.format(note.quantitySummary.fiscal)} | Fisico{' '}
                      {number.format(note.quantitySummary.physical)} | Alocado{' '}
                      {number.format(note.quantitySummary.allocated)} | Saldo{' '}
                      {number.format(
                        Math.max(0, note.quantitySummary.fiscal - note.quantitySummary.allocated),
                      )}{' '}
                      | Excesso{' '}
                      {number.format(
                        Math.max(0, note.quantitySummary.physical - note.quantitySummary.fiscal),
                      )}
                    </small>
                  )}
                  <small>Série {note.series}</small>
                </td>
                <td>{note.supplierName}</td>
                <td>{date(note.issued_at)}</td>
                <td className="rx-key-cell" title={note.access_key}>
                  {note.access_key}
                </td>
                <td>
                  <Badge tone={tone}>{status}</Badge>
                </td>
                {!readOnly && (
                  <td>
                    <Button className="rx-text-button" disabled={busy} onClick={() => open(note)}>
                      {note.status === 'received' ? 'Ver conferência' : 'Abrir'}
                    </Button>
                  </td>
                )}
              </tr>
            );
          })}
        </tbody>
      </table>
      {!notes.length && <p className="rx-empty">Nenhuma nota fiscal encontrada.</p>}
    </div>
  );
}

const tabs = [
  ['completed', 'Concluídas'],
  ['issues', 'Divergências'],
  ['pending', 'Pendências'],
  ['all', 'Histórico geral'],
];

export default function ReceivingReports({
  screen,
  notes,
  pending,
  alerts,
  suppliers,
  open,
  resolve,
  busy,
  readOnly = false,
  canResolve = true,
  companySelector,
}) {
  const {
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
    filteredPending,
    filteredAlerts,
    quantityTotals,
    pendingDemand,
    excessQuantity,
    download,
    heading,
  } = useReceivingReports({ screen, notes, pending, alerts });
  return (
    <>
      <header className="rx-header">
        <div className="w-full">
          <div className='-translate-y-4'>
            {companySelector}
          </div>
          <div className="w-full flex items-center justify-between">
            <div>
              <span className="rx-eyebrow">IMPORT LASER / CONFERÊNCIA</span>
              <h1>{heading}</h1>
              <p>Consulte conferências, divergências e solicitações por prioridade.</p>
            </div>
            <div className="rx-header-actions">
              <div className="rx-export">
                <Button
                  className="rx-primary"
                  aria-expanded={exportOpen}
                  onClick={() => setExportOpen(!exportOpen)}
                >
                  <Download size={15} /> Exportar PDF / CSV
                </Button>
                {exportOpen && (
                  <div className="rx-export-options">
                    <Button onClick={download}>
                      <FileSpreadsheet size={15} /> Baixar CSV
                    </Button>
                    <Button
                      onClick={() => {
                        setExportOpen(false);
                        window.print();
                      }}
                    >
                      Imprimir / salvar PDF
                    </Button>
                  </div>
                )}
              </div>
            </div>
          </div>
        </div>
      </header>
      {screen !== 'history' && (
        <nav className="rx-tabs" aria-label="Tipos de relatório">
          {(screen === 'pending'
            ? tabs.filter(([key]) => key === 'pending' || key === 'issues')
            : tabs
          ).map(([key, label]) => (
            <Button key={key} aria-pressed={tab === key} onClick={() => setTab(key)}>
              {label}
            </Button>
          ))}
        </nav>
      )}
      <section className="rx-card rx-filter-card">
        <h2>Filtros</h2>
        <div className="rx-filters">
          <label>
            Período
            <SelectField value={period} onChange={(event) => setPeriod(event.target.value)}>
              <option value="">Todo o histórico</option>
              <option value="7">Últimos 7 dias</option>
              <option value="30">Últimos 30 dias</option>
              <option value="90">Últimos 90 dias</option>
            </SelectField>
          </label>
          <label>
            Fornecedor
            <SelectField value={supplier} onChange={(event) => setSupplier(event.target.value)}>
              <option value="">Todos</option>
              {suppliers.map((row) => (
                <option key={row.id} value={row.id}>
                  {row.trade_name || row.legal_name}
                </option>
              ))}
            </SelectField>
          </label>
          <label>
            Buscar
            <span className="rx-input-icon">
              <Search size={15} />
              <Input
                value={term}
                onChange={(event) => setTerm(event.target.value)}
                placeholder={
                  tab === 'pending' ? 'Produto, cliente ou fornecedor' : 'NF-e, chave ou fornecedor'
                }
              />
            </span>
          </label>
        </div>
      </section>
      <div className="rx-stats rx-stats-three">
        <Stat label="Pendências em aberto" value={filteredPending.length} />
        <Stat
          label="Divergências ativas"
          value={filteredAlerts.filter((row) => row.status === 'open').length}
        />
        <Stat
          label="Conferências concluídas"
          value={filteredNotes.filter((note) => note.status === 'received').length}
        />
      </div>
      <div className="rx-stats rx-quantity-stats" aria-label="Totais de quantidades filtradas">
        <Stat label="Quantidade fiscal" value={number.format(quantityTotals.fiscal)} />
        <Stat label="Quantidade física" value={number.format(quantityTotals.physical)} />
        <Stat label="Quantidade alocada" value={number.format(quantityTotals.allocated)} />
        <Stat label="Saldo pendente de solicitações" value={number.format(pendingDemand)} />
        <Stat label="Excesso físico" value={number.format(excessQuantity)} />
      </div>
      <section className="rx-card">
        <h2>
          {
            {
              pending: 'Solicitações pendentes por prioridade',
              issues: 'Divergências de conferência',
              completed: 'Conferências concluídas',
              all: 'Notas fiscais',
            }[tab]
          }
        </h2>
        {tab === 'pending' ? (
          <div className="rx-table-wrap">
            <table className="rx-table">
              <thead>
                <tr>
                  <th>Prioridade</th>
                  <th>Fornecedor</th>
                  <th>Cliente</th>
                  <th>Produto</th>
                  <th>Saldo</th>
                  <th>Status</th>
                </tr>
              </thead>
              <tbody>
                {filteredPending.map((row) => (
                  <tr key={row.request_id}>
                    <td className="rx-priority">{batchLabel(row.batch_sequence)}</td>
                    <td>{row.supplier_name || '—'}</td>
                    <td>{row.customer_name}</td>
                    <td>{row.product_name}</td>
                    <td>
                      <strong>{number.format(row.pending_quantity)}</strong>
                    </td>
                    <td>
                      <Badge tone="warning">Pendente</Badge>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
            {!filteredPending.length && (
              <p className="rx-empty">Nenhuma solicitação pendente encontrada.</p>
            )}
          </div>
        ) : tab === 'issues' ? (
          <div className="rx-issues">
            {filteredAlerts.map((row) => (
              <article key={row.id}>
                <div>
                  <Badge tone={row.status === 'resolved' ? 'success' : 'danger'}>
                    {row.status === 'resolved' ? 'Resolvida' : 'Em aberto'}
                  </Badge>
                  <strong>{row.description}</strong>
                  <small>
                    {notesById.has(row.invoice_id)
                      ? noteLabel(notesById.get(row.invoice_id)) + ' · '
                      : ''}
                    {date(row.created_at)}
                  </small>
                  {row.resolution_notes && <p>{row.resolution_notes}</p>}
                </div>
                {canResolve && row.status === 'open' && (
                  <form
                    onSubmit={(event) => {
                      event.preventDefault();
                      resolve(row.id, new FormData(event.currentTarget).get('justification'));
                    }}
                  >
                    <label>
                      Resolução
                      <Input name="justification" required />
                    </label>
                    <Button className="rx-secondary" disabled={busy}>
                      Resolver
                    </Button>
                  </form>
                )}
              </article>
            ))}
            {!filteredAlerts.length && <p className="rx-empty">Nenhuma divergência encontrada.</p>}
          </div>
        ) : (
          <NoteTable notes={filteredNotes} open={open} busy={busy} readOnly={readOnly} />
        )}
      </section>
    </>
  );
}
