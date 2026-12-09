import React from 'react';
import { Button } from '@/components/ui/button.jsx';
import { number } from '../../../../domain/receivingWorkflow.js';
import { date, noteLabel, statusOf } from '../../../../domain/receivingReports.js';
import Badge from './Badge.jsx';

const textButtonClassName =
  'inline-flex items-center justify-center gap-[7px] border-0 bg-transparent px-0 py-[5px] text-[13px] font-semibold leading-[1.2] text-[#075fcf] hover:underline';
const emptyClassName = 'p-4 py-20 text-center text-[13px] text-[#586e8d]';

export default function NotesTable({ notes, open, busy, readOnly = false }) {
  return (
    <div className="min-h-[40vh] min-w-0 overflow-x-auto">
      <table className="w-full border-separate border-spacing-0 text-xs">
        <thead>
          <tr>
            {['Nota fiscal', 'Fornecedor', 'Emissão', 'Chave de acesso', 'Status'].map((label) => (
              <th
                key={label}
                className="bg-[#eef3fb] p-[11px_10px] text-left text-[10px] font-semibold uppercase text-[#586e8d] first:rounded-l-md last:rounded-r-md"
              >
                {label}
              </th>
            ))}
            {!readOnly && (
              <th className="rounded-r-md bg-[#eef3fb] p-[11px_10px]" aria-label="Ações" />
            )}
          </tr>
        </thead>
        <tbody>
          {notes.map((note) => {
            const [status, tone] = statusOf(note);
            return (
              <tr key={note.id} className="last:[&>td]:border-b-0">
                <td className="border-b border-[#eff3fa] p-3 align-middle last:border-0">
                  <strong>{noteLabel(note)}</strong>
                  {note.quantitySummary && (
                    <small className="mt-[3px] block text-[11px] text-[#586e8d]">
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
                  <small className="mt-[3px] block text-[11px] text-[#586e8d]">
                    Série {note.series}
                  </small>
                </td>
                <td className="border-b border-[#eff3fa] p-3 align-middle">{note.supplierName}</td>
                <td className="border-b border-[#eff3fa] p-3 align-middle">
                  {date(note.issued_at)}
                </td>
                <td
                  className="max-w-[170px] overflow-hidden text-ellipsis whitespace-nowrap border-b border-[#eff3fa] p-3 align-middle font-mono print:max-w-none"
                  title={note.access_key}
                >
                  {note.access_key}
                </td>
                <td className="border-b border-[#eff3fa] p-3 align-middle">
                  <Badge tone={tone}>{status}</Badge>
                </td>
                {!readOnly && (
                  <td className="border-b border-[#eff3fa] p-3 align-middle">
                    <Button
                      className={`${textButtonClassName} print:hidden`}
                      disabled={busy}
                      onClick={() => open(note)}
                    >
                      {note.status === 'received' ? 'Ver conferência' : 'Abrir'}
                    </Button>
                  </td>
                )}
              </tr>
            );
          })}
        </tbody>
      </table>
      {!notes.length && <p className={emptyClassName}>Nenhuma nota fiscal encontrada.</p>}
    </div>
  );
}
