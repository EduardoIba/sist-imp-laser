import React from 'react';
import { useSellerRequests } from '../hooks/use-seller-requests.js';

export default function SellerRequests({ api, company, onSignOut }) {
  const {
    suppliers,
    requests,
    customerName,
    setCustomerName,
    description,
    setDescription,
    quantity,
    setQuantity,
    supplierId,
    setSupplierId,
    editingId,
    editingUnassigned,
    error,
    busy,
    create,
    cancel,
    edit,
    resetForm,
  } = useSellerRequests(api, company.company_id);
  return (
    <main className="rx-app">
      <header className="rx-header">
        <div>
          <span className="rx-eyebrow">SOLICITAÇÕES / {company.legal_name}</span>
          <h1>Minhas solicitações</h1>
          <p>
            Solicitações com fornecedor entram no lote aberto. Sem fornecedor, aguardam
            classificação por Compras.
          </p>
        </div>
        <button className="rx-secondary" onClick={onSignOut}>
          Sair
        </button>
      </header>
      <form className="rx-card" onSubmit={create}>
        <h2>Nova solicitação</h2>
        <label>
          Cliente
          <input
            required
            value={customerName}
            onChange={(event) => setCustomerName(event.target.value)}
          />
        </label>
        <label>
          Produto / descrição
          <input
            required
            value={description}
            onChange={(event) => setDescription(event.target.value)}
          />
        </label>
        <label>
          Quantidade
          <input
            required
            type="number"
            min="0.0001"
            step="0.0001"
            value={quantity}
            onChange={(event) => setQuantity(event.target.value)}
          />
        </label>
        <label>
          Fornecedor (opcional)
          <select
            value={supplierId}
            disabled={editingUnassigned}
            onChange={(event) => setSupplierId(event.target.value)}
          >
            <option value="">Aguardando classificação por Compras</option>
            {suppliers.map((row) => (
              <option key={row.id} value={row.id}>
                {row.trade_name || row.legal_name}
              </option>
            ))}
          </select>
        </label>
        <button className="rx-primary" disabled={busy}>
          {editingId ? 'Salvar alterações' : 'Cadastrar solicitação'}
        </button>
        {editingUnassigned && <small>A classificação do fornecedor é feita por Compras.</small>}
        {editingId && (
          <button type="button" className="rx-secondary" onClick={resetForm}>
            Cancelar edição
          </button>
        )}
      </form>
      <section className="rx-card">
        <h2>Histórico</h2>
        {requests.length === 0 ? (
          <p>Nenhuma solicitação cadastrada.</p>
        ) : (
          <div className="rx-table-wrap">
            <table>
              <thead>
                <tr>
                  <th>Produto</th>
                  <th>Quantidade</th>
                  <th>Criada em</th>
                  <th>Situação</th>
                  <th />
                </tr>
              </thead>
              <tbody>
                {requests.map((row) => (
                  <tr key={row.id}>
                    <td>{row.description}</td>
                    <td>{row.quantity}</td>
                    <td>{new Date(row.created_at).toLocaleString('pt-BR')}</td>
                    <td>
                      {!row.supplier_id
                        ? 'Aguardando classificação por Compras'
                        : row.batch_status === 'open'
                          ? 'No lote aberto'
                          : row.batch_status === 'confirmed'
                            ? 'Lote fechado'
                            : row.status}
                    </td>
                    <td>
                      {row.status === 'open' && row.batch_status !== 'confirmed' && (
                        <span className="seller-row-actions">
                          <button
                            className="rx-secondary"
                            disabled={busy}
                            onClick={() => edit(row)}
                          >
                            Editar
                          </button>
                          <button
                            className="rx-secondary"
                            disabled={busy}
                            onClick={() => cancel(row.id)}
                          >
                            Cancelar
                          </button>
                        </span>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>
      {error && (
        <p className="rx-error" role="alert">
          {error}
        </p>
      )}
    </main>
  );
}
