import { Button } from '@/components/ui/button.jsx';
import { SonnerAlert } from '@/components/ui/sonner-alert.jsx';
import React, { useEffect, useState } from 'react';
import { CircleAlert } from 'lucide-react';
import { date, noteLabel } from '../domain/receivingReports.js';
import './receiving.css';

export default function BuyerReceivingAlerts({ api, onOpenReports }) {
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
    <section className="panel rx-buyer-alerts" aria-label="Alertas ativos de conferência">
      <div className="rx-buyer-alerts-title">
        <CircleAlert size={18} />
        <div>
          <h2>
            {error ? 'Não foi possível carregar os alertas' : 'Alertas de conferência ativos'}
          </h2>
          {!error && <p>{alerts.length} ocorrência(s) aguardando análise de Compras.</p>}
        </div>
        {!error && (
          <Button className="rx-text-button" onClick={onOpenReports}>
            Ver relatórios
          </Button>
        )}
      </div>
      {error ? (
        <SonnerAlert message={error} />
      ) : (
        <ul>
          {alerts.map((alert) => {
            const note = notes.get(alert.invoice_id);
            return (
              <li key={alert.id}>
                <span>{alert.description}</span>
                <small>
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
