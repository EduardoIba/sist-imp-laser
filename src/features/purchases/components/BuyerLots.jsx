import { Button } from '@/components/ui/button.jsx';
import { SelectField } from '@/components/ui/select-field.jsx';
import { SonnerAlert } from '@/components/ui/sonner-alert.jsx';
import React from 'react';
import { useBuyerLots } from '../hooks/use-buyer-lots.js';

export default function BuyerLots({ api, company }) {
  const {
    requests,
    suppliers,
    classifications,
    setClassifications,
    error,
    busy,
    groups,
    classify,
    close,
  } = useBuyerLots(api, company.company_id);
  return (
    <section className="panel buyer-lots">
      <div className="panelHead">
        <div>
          <h2 className="text-lg font-semibold">Solicitações de vendedores por lote</h2>
          <p className="muted">Prioridade segue lote mais antigo e cadastro original.</p>
        </div>
      </div>
      {[...groups.values()].map((group) => (
        <section className="buyer-lot-group" key={group.batchId || group.rows[0].id}>
          <header>
            <strong>
              {group.batchId
                ? `Lote · ${group.supplier || 'Fornecedor'}`
                : 'Aguardando classificação por Compras'}
            </strong>
            {group.batchId && (
              <>
                <span className="muted">{group.status === 'open' ? 'Aberto' : 'Fechado'}</span>
                {group.status === 'open' && (
                  <Button
                    className="secondary"
                    disabled={busy}
                    onClick={() => close(group.batchId)}
                  >
                    Fechar lote
                  </Button>
                )}
              </>
            )}
          </header>
          <ul>
            {group.rows.map((row) => (
              <li key={row.id}>
                <span>
                  <strong>{row.description}</strong> · {row.customer_name} · {row.quantity} ·{' '}
                  {new Date(row.created_at).toLocaleString('pt-BR')}
                </span>
                {!row.batch_id && row.status === 'open' && (
                  <span className="buyer-classify">
                    <SelectField
                      aria-label="Fornecedor para classificação"
                      value={classifications[row.id] || ''}
                      onChange={(event) =>
                        setClassifications((current) => ({
                          ...current,
                          [row.id]: event.target.value,
                        }))
                      }
                    >
                      <option value="">Selecione fornecedor</option>
                      {suppliers.map((item) => (
                        <option key={item.id} value={item.id}>
                          {item.trade_name || item.legal_name}
                        </option>
                      ))}
                    </SelectField>
                    <Button
                      className="secondary"
                      disabled={busy || !classifications[row.id]}
                      onClick={() => classify(row)}
                    >
                      Classificar
                    </Button>
                  </span>
                )}
              </li>
            ))}
          </ul>
        </section>
      ))}
      {requests.length === 0 && (
        <p className="muted">Nenhuma solicitação de vendedor para esta empresa.</p>
      )}
      {error && <SonnerAlert message={error} />}
    </section>
  );
}
