import React, { useState } from 'react';
import { Download, FileSpreadsheet, Search } from 'lucide-react';
import { exportCsv, number } from '../domain/receivingWorkflow.js';

const date = (value) => (value ? new Date(value).toLocaleDateString('pt-BR') : '—');
export const batchLabel = (value) => 'Lote ' + String(value).padStart(3, '0');
export const noteLabel = (note) => 'NF-e ' + note.invoice_number;
const statusOf = (note) =>
  note.status === 'received'
    ? ['Finalizada', 'success']
    : note.inspection?.status === 'in_progress'
      ? ['Em conferência', 'blue']
      : ['Aguardando', 'warning'];

export function Badge({ tone = 'blue', children }) {
  const tones = {
    blue: 'bg-[#e7f0ff] text-[#175ba7]',
    neutral: 'bg-[#eef3fb] text-[#586e8d]',
    success: 'bg-[#e4f5ea] text-[#17623c]',
    warning: 'bg-[#fff1d7] text-[#835109]',
    danger: 'bg-[#ffeeee] text-[#a62727]',
  };
  return (
    <span
      className={`inline-block w-fit whitespace-nowrap rounded-md px-2 py-[5px] text-[11px] font-semibold ${tones[tone] || tones.blue}`}
    >
      {children}
    </span>
  );
}

export function Stat({ label, value }) {
  return (
    <article className="rounded-[14px] bg-white p-[17px] min-[641px]:p-[22px_24px] max-[640px]:p-[13px] [&>span]:mb-1.5 [&>span]:block [&>span]:text-xs [&>span]:text-[#586e8d] [&>strong]:text-[25px] [&>strong]:leading-[1.1] [&>strong]:tracking-[-0.025em] max-[640px]:[&>strong]:text-[21px]">
      <span>{label}</span>
      <strong>{value}</strong>
    </article>
  );
}

export function NoteTable({ notes, open, busy }) {
  return (
    <div className="min-w-0 overflow-x-auto">
      <table className="w-full border-separate border-spacing-0 text-xs [&_th:first-child]:rounded-l-md [&_th:last-child]:rounded-r-md [&_tbody_tr:last-child_td]:border-0 [&_td_small]:mt-[3px] [&_td_small]:block [&_td_small]:text-[11px] [&_td_small]:text-[#586e8d]">
        <thead>
          <tr>
            <th>Nota fiscal</th>
            <th>Fornecedor</th>
            <th>Emissão</th>
            <th>Chave de acesso</th>
            <th>Status</th>
            <th aria-label="Ações" />
          </tr>
        </thead>
        <tbody>
          {notes.map((note) => {
            const [status, tone] = statusOf(note);
            return (
              <tr key={note.id}>
                <td>
                  <strong>{noteLabel(note)}</strong>
                  <small>Série {note.series}</small>
                </td>
                <td>{note.supplierName}</td>
                <td>{date(note.issued_at)}</td>
                <td
                  className="max-w-[170px] overflow-hidden text-ellipsis font-mono"
                  title={note.access_key}
                >
                  {note.access_key}
                </td>
                <td>
                  <Badge tone={tone}>{status}</Badge>
                </td>
                <td>
                  <button
                    className="inline-flex cursor-pointer items-center justify-center gap-[7px] bg-transparent px-0 py-[5px] text-[13px] font-semibold leading-[1.2] text-[#075fcf] hover:underline disabled:cursor-not-allowed disabled:opacity-[0.62]"
                    disabled={busy}
                    onClick={() => open(note)}
                  >
                    {note.status === 'received' ? 'Ver conferência' : 'Abrir'}
                  </button>
                </td>
              </tr>
            );
          })}
        </tbody>
      </table>
      {!notes.length && (
        <p className="p-4 text-center text-[13px] text-[#586e8d]">
          Nenhuma nota fiscal encontrada.
        </p>
      )}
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
}) {
  const [tab, setTab] = useState(
    screen === 'pending' ? 'pending' : screen === 'history' ? 'all' : 'completed',
  );
  const [period, setPeriod] = useState('');
  const [supplier, setSupplier] = useState('');
  const [term, setTerm] = useState('');
  const [exportOpen, setExportOpen] = useState(false);
  const notesById = new Map(notes.map((note) => [note.id, note]));
  const query = term.trim().toLocaleLowerCase('pt-BR');
  const matches = (...fields) => fields.join(' ').toLocaleLowerCase('pt-BR').includes(query);
  const after = period ? Date.now() - Number(period) * 86400000 : 0;
  const dateMatches = (value) => !after || (value && new Date(value).getTime() >= after);
  const vendorMatches = (id) => !supplier || id === supplier;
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

  function download() {
    const [headers, rows] =
      tab === 'pending'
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
        : tab === 'issues'
          ? [
              ['Nota fiscal', 'Ocorrência', 'Data', 'Status', 'Resolução'],
              filteredAlerts.map((row) => [
                notesById.get(row.invoice_id)?.invoice_number,
                row.description,
                date(row.created_at),
                row.status === 'resolved' ? 'Resolvida' : 'Em aberto',
                row.resolution_notes,
              ]),
            ]
          : [
              ['Nota fiscal', 'Fornecedor', 'Emissão', 'Chave de acesso', 'Status'],
              filteredNotes.map((note) => [
                noteLabel(note),
                note.supplierName,
                date(note.issued_at),
                note.access_key,
                statusOf(note)[0],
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
  return (
    <>
      <header className="mb-7 flex flex-row items-center justify-between gap-[18px] max-[640px]:mb-[17px] max-[640px]:items-start max-[640px]:gap-[10px] [&_h1]:my-[11px_0_6px] [&_h1]:text-[clamp(26px,3vw,34px)] [&_h1]:leading-[1.12] [&_h1]:tracking-[-0.025em] max-[640px]:[&_h1]:text-[23px] [&_p]:m-0 [&_p]:text-[13px] [&_p]:leading-[1.5] [&_p]:text-[#586e8d] max-[640px]:[&_p]:text-xs max-[640px]:[&_button]:max-w-[140px] max-[640px]:[&_button]:min-h-[37px] max-[640px]:[&_button]:px-[9px] max-[640px]:[&_button]:py-2 max-[640px]:[&_button]:text-[11px]">
        <div>
          <span className="text-[11px] font-bold text-[#075dcf]">IMPORT LASER / CONFERÊNCIA</span>
          <h1>{heading}</h1>
          <p>Consulte conferências, divergências e solicitações por prioridade.</p>
        </div>
        <div className="relative flex-none">
          <button
            className="inline-flex min-h-[42px] cursor-pointer items-center justify-center gap-[7px] rounded-[9px] border border-[#146fe5] bg-[#146fe5] px-4 py-3 text-[13px] font-semibold leading-[1.2] text-white hover:bg-[#095ecb] disabled:cursor-not-allowed disabled:opacity-[0.62]"
            aria-expanded={exportOpen}
            onClick={() => setExportOpen(!exportOpen)}
          >
            <Download size={15} /> Exportar PDF / CSV
          </button>
          {exportOpen && (
            <div className="absolute right-0 top-[calc(100%+8px)] z-10 w-max rounded-lg bg-white p-1.5 shadow-[0_8px_24px_#15294720] [&_button]:flex [&_button]:items-center [&_button]:gap-1.5 [&_button]:border-0 [&_button]:bg-transparent [&_button]:p-2 [&_button]:text-xs [&_button]:text-[#172640] [&_button:hover]:bg-[#eef3fb]">
              <button onClick={download}>
                <FileSpreadsheet size={15} /> Baixar CSV
              </button>
              <button
                onClick={() => {
                  setExportOpen(false);
                  window.print();
                }}
              >
                Imprimir / salvar PDF
              </button>
            </div>
          )}
        </div>
      </header>
      {screen !== 'history' && (
        <nav
          className="mb-[18px] flex flex-wrap gap-[7px] overflow-visible [&_button]:min-w-[108px] [&_button]:cursor-pointer [&_button]:rounded-lg [&_button]:border-0 [&_button]:bg-white [&_button]:px-[13px] [&_button]:py-[10px] [&_button]:text-left [&_button]:text-xs [&_button]:text-[#172640] [&_button[aria-pressed=true]]:bg-[#e7effe] [&_button[aria-pressed=true]]:font-bold [&_button[aria-pressed=true]]:text-[#075fcf] max-[640px]:[&_button]:min-w-0"
          aria-label="Tipos de relatório"
        >
          {(screen === 'pending'
            ? tabs.filter(([key]) => key === 'pending' || key === 'issues')
            : tabs
          ).map(([key, label]) => (
            <button key={key} aria-pressed={tab === key} onClick={() => setTab(key)}>
              {label}
            </button>
          ))}
        </nav>
      )}
      <section className="min-w-0 rounded-[14px] bg-white p-[22px_24px] [&+&]:mt-5 [&_h2]:mb-[14px] [&_h2]:mt-0 [&_h2]:text-[17px] [&_h3]:my-2 [&_h3]:text-[13px] pt-[17px]">
        <h2>Filtros</h2>
        <div className="grid grid-cols-3 gap-4 max-[640px]:grid-cols-1 [&_select]:mt-[5px] [&_select]:block [&_select]:w-full [&_span]:mt-[5px]">
          <label>
            Período
            <select value={period} onChange={(event) => setPeriod(event.target.value)}>
              <option value="">Todo o histórico</option>
              <option value="7">Últimos 7 dias</option>
              <option value="30">Últimos 30 dias</option>
              <option value="90">Últimos 90 dias</option>
            </select>
          </label>
          <label>
            Fornecedor
            <select value={supplier} onChange={(event) => setSupplier(event.target.value)}>
              <option value="">Todos</option>
              {suppliers.map((row) => (
                <option key={row.id} value={row.id}>
                  {row.trade_name || row.legal_name}
                </option>
              ))}
            </select>
          </label>
          <label>
            Buscar
            <span className="flex min-w-0 items-center gap-2 rounded-lg bg-[#eef3fb] px-3 text-[#617c9d] [&_input]:m-0 [&_input]:w-full [&_input]:border-0 [&_input]:bg-transparent [&_input]:pl-0 [&_input]:min-w-0 [&_svg]:flex-none">
              <Search size={15} />
              <input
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
      <div className="my-4 grid grid-cols-4 gap-4 max-[640px]:grid-cols-2 max-[640px]:gap-2 grid-cols-3 max-[640px]:grid-cols-2">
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
      <section className="min-w-0 rounded-[14px] bg-white p-[22px_24px] [&+&]:mt-5 [&_h2]:mb-[14px] [&_h2]:mt-0 [&_h2]:text-[17px] [&_h3]:my-2 [&_h3]:text-[13px]">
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
          <div className="min-w-0 overflow-x-auto">
            <table className="w-full border-separate border-spacing-0 text-xs [&_th:first-child]:rounded-l-md [&_th:last-child]:rounded-r-md [&_tbody_tr:last-child_td]:border-0 [&_td_small]:mt-[3px] [&_td_small]:block [&_td_small]:text-[11px] [&_td_small]:text-[#586e8d]">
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
                    <td className="font-bold text-[#075fcf]">{batchLabel(row.batch_sequence)}</td>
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
              <p className="p-4 text-center text-[13px] text-[#586e8d]">
                Nenhuma solicitação pendente encontrada.
              </p>
            )}
          </div>
        ) : tab === 'issues' ? (
          <div className="[&_article]:border-b [&_article]:border-[#eff3fa] [&_article]:py-3 [&_article>div]:flex [&_article>div]:flex-wrap [&_article>div]:items-center [&_article>div]:gap-2 [&_article_small]:text-[#586e8d] [&_form]:mt-2 [&_form]:flex [&_form]:items-end [&_form]:gap-2 [&_label]:flex-1">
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
                {row.status === 'open' && (
                  <form
                    onSubmit={(event) => {
                      event.preventDefault();
                      resolve(row.id, new FormData(event.currentTarget).get('justification'));
                    }}
                  >
                    <label>
                      Resolução
                      <input name="justification" required />
                    </label>
                    <button
                      className="inline-flex min-h-[42px] cursor-pointer items-center justify-center gap-[7px] rounded-[9px] border border-transparent bg-white px-4 py-3 text-[13px] font-semibold leading-[1.2] text-[#172640] hover:bg-[#eef3fb] disabled:cursor-not-allowed disabled:opacity-[0.62]"
                      disabled={busy}
                    >
                      Resolver
                    </button>
                  </form>
                )}
              </article>
            ))}
            {!filteredAlerts.length && (
              <p className="p-4 text-center text-[13px] text-[#586e8d]">
                Nenhuma divergência encontrada.
              </p>
            )}
          </div>
        ) : (
          <NoteTable notes={filteredNotes} open={open} busy={busy} />
        )}
      </section>
    </>
  );
}
