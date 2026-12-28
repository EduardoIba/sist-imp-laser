import React from 'react';
import { Button } from '@/components/ui/button.jsx';
import { Input } from '@/components/ui/input.jsx';
import { date, noteLabel } from '../../../../domain/receivingReports.js';
import { repairMojibake } from '@/shared/text/repairMojibake.js';
import Badge from './Badge.jsx';

const secondaryButtonClassName =
  'inline-flex min-h-[42px] items-center justify-center gap-[7px] rounded-[9px] border border-transparent bg-white px-4 py-3 text-[13px] font-semibold leading-[1.2] text-[#172640] hover:bg-[#eef3fb]';
const emptyClassName = 'p-4 py-20 text-center text-[13px] text-[#586e8d]';

export default function IssuesList({ rows, notesById, resolve, busy, canResolve }) {
  return (
    <div>
      {rows.map((row) => (
        <article key={row.id} className="border-b border-[#eff3fa] py-3 last:border-0">
          <div className="flex flex-wrap items-center gap-2">
            <Badge tone={row.status === 'resolved' ? 'success' : 'danger'}>
              {row.status === 'resolved' ? 'Resolvida' : 'Em aberto'}
            </Badge>
            <strong>{repairMojibake(row.description)}</strong>
            {row.occurrence_type === 'excess' && (
              <span>
                +
                {Number((row.received_quantity - row.expected_quantity).toFixed(4)).toLocaleString(
                  'pt-BR',
                  { maximumFractionDigits: 4 },
                )}{' '}
                un.
              </span>
            )}
            <small className="text-[#586e8d]">
              {notesById.has(row.invoice_id)
                ? repairMojibake(noteLabel(notesById.get(row.invoice_id))) + ' · '
                : ''}
              {date(row.created_at)}
            </small>
            {row.resolution_notes && (
              <p className="mt-2 text-sm">{repairMojibake(row.resolution_notes)}</p>
            )}
          </div>
          {canResolve && row.status === 'open' && (
            <form
              className="mt-2 flex items-end gap-2 max-[640px]:flex-col max-[640px]:items-stretch print:hidden"
              onSubmit={(event) => {
                event.preventDefault();
                resolve(row.id, new FormData(event.currentTarget).get('justification'));
              }}
            >
              <label className="min-w-0 flex-1 text-xs font-semibold text-[#435b7c]">
                Resolução
                <Input
                  className="mt-1 min-h-[42px] rounded-[7px] border border-transparent bg-[#eef3fb] px-[11px] py-[10px] text-[13px] text-[#172640]"
                  name="justification"
                  required
                />
              </label>
              <Button className={secondaryButtonClassName} disabled={busy}>
                Resolver
              </Button>
            </form>
          )}
        </article>
      ))}
      {!rows.length && <p className={emptyClassName}>Nenhuma divergência encontrada.</p>}
    </div>
  );
}
