import { Button } from '@/components/ui/button.jsx';
import { Input } from '@/components/ui/input.jsx';
import React from 'react';

export function Occurrences({ alerts, onResolve }) {
  return (
    <section className="panel">
      <h2 className="text-lg font-semibold">Ocorrências de conferência</h2>
      {!alerts.length && <p className='text-sm text-gray-400'>Nenhuma ocorrência registrada.</p>}
      {alerts.map((alert) => (
        <div key={alert.id} className="occurrence-body">
          <p>
            {alert.description} · {alert.status === 'resolved' ? 'Resolvida' : 'Em aberto'}
          </p>
          {alert.resolution_notes && <p>{alert.resolution_notes}</p>}
          {alert.status === 'open' && (
            <form
              onSubmit={(event) => {
                event.preventDefault();
                onResolve(alert.id, new FormData(event.currentTarget).get('justification'));
              }}
            >
              <label>
                Resolução
                <Input name="justification" required />
              </label>
              <Button className="secondary">Registrar resolução</Button>
            </form>
          )}
        </div>
      ))}
    </section>
  );
}
