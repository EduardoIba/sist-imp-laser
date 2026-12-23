import { Button } from '@/components/ui/button.jsx';
import { Input } from '@/components/ui/input.jsx';
import React from 'react';

export function Occurrences({ alerts, onResolve, saving }) {
  return (
    <section className="mb-5 min-w-0 [overflow-wrap:anywhere] rounded-[15px] border border-[#e6ebf2] bg-white p-[23px] shadow-[0_5px_20px_#233d6410]">
      <h2 className="mb-5 text-[17px] font-semibold">Ocorrências de conferência</h2>
      {!alerts.length && <p className="text-sm text-gray-400">Nenhuma ocorrência registrada.</p>}
      {alerts.map((alert) => (
        <div key={alert.id} className="min-w-0 border-t py-3">
          <strong>
            {[
              alert.product_code,
              alert.product_name,
              alert.supplier_name,
              'NF-e ' + alert.invoice_number,
            ]
              .filter(Boolean)
              .join(' · ')}
          </strong>
          {alert.quantity != null && (
            <p>
              Quantidade da ocorrência{' '}
              {Number(alert.quantity).toLocaleString('pt-BR', { maximumFractionDigits: 4 })}
            </p>
          )}
          {(alert.destinations ?? []).map((d, index) => (
            <p key={index}>
              {[d.customer, d.batch != null && 'Lote ' + d.batch, d.code]
                .filter(Boolean)
                .join(' · ')}
            </p>
          ))}
          <p>
            {alert.description} · {alert.status === 'resolved' ? 'Resolvida' : 'Em aberto'}
          </p>
          {alert.resolution_notes && <p>{alert.resolution_notes}</p>}
          {alert.status === 'open' && (
            <form
              className="flex flex-wrap items-end gap-2"
              onSubmit={(event) => {
                event.preventDefault();
                onResolve(alert.id, new FormData(event.currentTarget).get('justification'));
              }}
            >
              <label className="mb-2 block min-w-0 flex-[1_1_180px] text-xs font-semibold text-[#53647c]">
                Resolução
                <Input
                  className="mt-1 min-h-[42px] rounded-[7px] border border-[#d8e0eb] bg-white px-3 py-2.5 text-sm"
                  name="justification"
                  required
                />
              </label>
              <Button
                disabled={saving}
                className="min-h-[42px] rounded-lg border border-[#d6deeb] bg-white px-[14px] py-2.5 font-semibold text-[#34445b] hover:bg-[#f5f8fc]"
              >
                Registrar resolução
              </Button>
            </form>
          )}
        </div>
      ))}
    </section>
  );
}
