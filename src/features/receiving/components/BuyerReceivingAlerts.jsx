import { Button } from '@/components/ui/button.jsx';
import { SonnerAlert } from '@/components/ui/sonner-alert.jsx';
import React, { useEffect, useState } from 'react';
import { CircleAlert } from 'lucide-react';
import { date, noteLabel } from '../domain/receivingReports.js';

const textButtonClassName =
  'inline-flex shrink-0 items-center justify-center gap-[7px] border-0 bg-transparent px-0 py-[5px] text-[13px] font-semibold text-[#075fcf] hover:underline';

export default function BuyerReceivingAlerts({ api, onOpenReports, reportsLabel }) {
  const [alerts, setAlerts] = useState([]);
  const [notes, setNotes] = useState(new Map());
  const [error, setError] = useState('');

  useEffect(() => {
    let active = true;
    async function load() {
      try {
        const rows = await api.select('occurrences', {
          status: 'eq.open',
          order: 'created_at.desc,id',
          limit: 5,
        });
        const invoiceIds = [...new Set(rows.map((row) => row.invoice_id))];
        const invoices = invoiceIds.length
          ? await api.select('invoices', {
              id: 'in.(' + invoiceIds.join(',') + ')',
              select: 'id,invoice_number,series,access_key,issued_at',
            })
          : [];
        if (!active) return;
        setAlerts(rows);
        setNotes(new Map(invoices.map((note) => [note.id, note])));
        setError('');
      } catch (failure) {
        if (active) setError(failure.message);
      }
    }
    load();
    const refresh = window.setInterval(load, 60000);
    return () => {
      active = false;
      window.clearInterval(refresh);
    };
  }, [api]);

  if (!alerts.length && !error) return null;
  return (
    <section
      className="min-w-0 rounded-[14px] border border-slate-200 bg-white p-5 shadow-sm"
      aria-label="Alertas ativos de conferência"
    >
      <div className="flex items-center gap-3 max-[640px]:flex-wrap max-[640px]:items-start">
        <CircleAlert size={18} />
        <div className="min-w-0 flex-1">
          <h2 className="m-0 text-base font-semibold">
            {error ? 'Não foi possível carregar os alertas' : 'Alertas de conferência ativos'}
          </h2>
          {!error && (
            <p className="m-0 text-sm text-slate-500">
              {alerts.length} ocorrência(s) aguardando análise de Compras.
            </p>
          )}
        </div>
        {!error && (
          <Button className={textButtonClassName} onClick={onOpenReports}>
            {reportsLabel}
          </Button>
        )}
      </div>
      {error ? (
        <SonnerAlert message={error} />
      ) : (
        <ul className="mt-3.5 grid list-none gap-2 p-0">
          {alerts.map((alert) => {
            const note = notes.get(alert.invoice_id);
            return (
              <li
                className="flex justify-between gap-4 border-t border-slate-200 pt-2 max-[640px]:flex-col max-[640px]:gap-1"
                key={alert.id}
              >
                <span>{alert.description}</span>
                <small className="whitespace-nowrap text-slate-500">
                  {note ? noteLabel(note) : 'NF-e'} · {date(alert.created_at)}
                </small>
              </li>
            );
          })}
        </ul>
      )}
    </section>
  );
}
