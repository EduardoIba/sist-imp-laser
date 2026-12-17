import React, { useEffect, useState } from 'react';
import { history } from '../domain/companyHistory.js';
export default function CompanyHistory({ api, company }) {
  const [state, set] = useState({});
  useEffect(() => {
    if (!api || !company) return;
    let current = true;
    set({});
    history(api, company, () => current)
      .then((rows) => {
        if (current) set({ rows });
      })
      .catch((error) => {
        if (current) set({ error });
      });
    return () => {
      current = false;
    };
  }, [api, company]);
  if (!api || !company) return <p>Selecione uma empresa na conta conectada.</p>;
  if (state.error) return <p role="alert">Falha ao carregar compras.</p>;
  if (!state.rows) return <p role="status">Carregando compras…</p>;
  if (!state.rows.length) return <p>Nenhuma compra efetivada.</p>;
  return state.rows.map((row) => (
    <p key={row.id}>
      {row.product} · {row.quantity} · {row.status === 'voided' ? 'Anulada' : 'Ativa'}
    </p>
  ));
}
