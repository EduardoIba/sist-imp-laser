import React from 'react';
import { useBuyerBudgets } from '../hooks/use-buyer-budgets.js';

export default function BuyerBudgets({ api, company }) {
  const {
    suppliers,
    requests,
    budgets,
    supplierId,
    setSupplierId,
    batchId,
    setBatchId,
    file,
    preparePdf,
    extractedLines,
    extractionBudgetId,
    extractMessage,
    extracting,
    activeBudget,
    setActiveBudget,
    line,
    setLine,
    reasons,
    setReasons,
    corrections,
    setCorrections,
    error,
    busy,
    selected,
    supplierLots,
    matchedRequests,
    compared,
    upload,
    addLine,
    decide,
    openPdf,
  } = useBuyerBudgets(api, company.company_id);
  return (
    <section className="panel buyer-budgets">
      <div className="panelHead">
        <div>
          <h2>Orçamentos de fornecedor (PDF)</h2>
          <p className="muted">
            Revisão comercial separada da NF-e, da contagem física e dos saldos. Confira o PDF ao
            transcrever as linhas.
          </p>
        </div>
      </div>
      <form className="budget-upload" onSubmit={upload}>
        <label>
          Fornecedor
          <select
            required
            value={supplierId}
            onChange={(event) => {
              setSupplierId(event.target.value);
              setBatchId('');
            }}
          >
            <option value="">Selecione</option>
            {suppliers.map((row) => (
              <option key={row.id} value={row.id}>
                {row.trade_name || row.legal_name}
              </option>
            ))}
          </select>
        </label>
        <label>
          Lote relacionado (opcional)
          <select value={batchId} onChange={(event) => setBatchId(event.target.value)}>
            <option value="">Sem vínculo com lote</option>
            {supplierLots.map((row) => (
              <option key={row.batch_id} value={row.batch_id}>
                Lote · {row.created_at.slice(0, 10)} · {row.supplier_name}
              </option>
            ))}
          </select>
        </label>
        <label>
          PDF
          <input
            type="file"
            accept="application/pdf,.pdf"
            onChange={(event) => preparePdf(event.target.files?.[0] || null)}
          />
        </label>
        <button className="primary" disabled={busy || extracting || !supplierId || !file}>
          Anexar orçamento
        </button>
      </form>
      {extracting && (
        <p className="muted" role="status">
          Lendo texto do PDF localmente…
        </p>
      )}
      {extractMessage && (
        <p className="muted" role="status">
          {extractMessage}
        </p>
      )}
      {file && extractedLines.length > 0 && (
        <p className="muted" role="status">
          {extractedLines.length} linha(s) candidata(s) encontradas. Anexe o PDF para revisar cada
          uma.
        </p>
      )}
      {budgets.length > 0 && (
        <>
          <label>
            Orçamento
            <select value={activeBudget} onChange={(event) => setActiveBudget(event.target.value)}>
              {budgets.map((row) => (
                <option key={row.id} value={row.id}>
                  {row.supplier_name} · {new Date(row.created_at).toLocaleDateString('pt-BR')} ·{' '}
                  {row.original_filename}
                </option>
              ))}
            </select>
          </label>
          {selected && (
            <>
              <button className="secondary" onClick={() => openPdf(selected)}>
                Abrir PDF original
              </button>
              {selected.id === extractionBudgetId && extractedLines.length > 0 && (
                <section className="budget-extracted-lines">
                  <h3>Linhas extraídas para revisão</h3>
                  <p className="muted">
                    Extração local do PDF. Confira os campos contra o documento; nenhuma linha cria
                    vínculo ou altera saldo automaticamente.
                  </p>
                  {extractedLines.map((candidate) => (
                    <article key={candidate.candidateId}>
                      <div>
                        <strong>{candidate.description}</strong>
                        <span>
                          Código {candidate.supplierCode || 'não identificado'} · Qtd.{' '}
                          {candidate.quantity} · Unitário {candidate.unitPrice} · Total{' '}
                          {candidate.lineTotal}
                        </span>
                        <small>
                          Confiança {candidate.confidence === 'high' ? 'alta' : 'baixa'} · Revisão
                          humana obrigatória · {candidate.rawText}
                        </small>
                      </div>
                      <button
                        className="secondary"
                        type="button"
                        onClick={() =>
                          setLine({
                            code: candidate.supplierCode,
                            description: candidate.description,
                            quantity: candidate.quantity,
                            unitPrice: candidate.unitPrice,
                            total: candidate.lineTotal,
                            requestId: '',
                            sourceText: candidate.rawText,
                            extractionConfidence: candidate.confidence,
                            candidateId: candidate.candidateId,
                          })
                        }
                      >
                        Revisar linha
                      </button>
                    </article>
                  ))}
                </section>
              )}
              <form className="budget-line-form" onSubmit={addLine}>
                <h3>
                  {line.candidateId ? 'Revisar linha extraída' : 'Adicionar linha manualmente'}
                </h3>
                <label>
                  Código fornecedor
                  <input
                    value={line.code}
                    onChange={(event) => setLine({ ...line, code: event.target.value })}
                  />
                </label>
                <label>
                  Descrição
                  <input
                    required
                    value={line.description}
                    onChange={(event) => setLine({ ...line, description: event.target.value })}
                  />
                </label>
                <label>
                  Quantidade
                  <input
                    type="number"
                    min="0.0001"
                    step="0.0001"
                    value={line.quantity}
                    onChange={(event) => setLine({ ...line, quantity: event.target.value })}
                  />
                </label>
                <label>
                  Preço unitário
                  <input
                    type="number"
                    min="0"
                    step="0.000001"
                    value={line.unitPrice}
                    onChange={(event) => setLine({ ...line, unitPrice: event.target.value })}
                  />
                </label>
                <label>
                  Total
                  <input
                    type="number"
                    min="0"
                    step="0.01"
                    value={line.total}
                    onChange={(event) => setLine({ ...line, total: event.target.value })}
                  />
                </label>
                <label>
                  Solicitação comparada
                  <select
                    value={line.requestId}
                    onChange={(event) => setLine({ ...line, requestId: event.target.value })}
                  >
                    <option value="">Correspondência incerta / sem vínculo</option>
                    {matchedRequests.map((row) => (
                      <option key={row.id} value={row.id}>
                        {row.description} · {row.customer_name} · {row.quantity}
                      </option>
                    ))}
                  </select>
                </label>
                <button className="primary" disabled={busy}>
                  Salvar linha revisada
                </button>
              </form>
              <div className="budget-review-list">
                {compared.map((item) => (
                  <article key={item.id}>
                    <strong>
                      Linha {item.line_number}: {item.description}
                    </strong>
                    <span>
                      {item.supplier_code || 'Sem código'} · Qtd. {item.quantity ?? '—'} · Unitário{' '}
                      {item.unit_price ?? '—'} · Total {item.line_total ?? '—'}
                    </span>
                    {item.source_text && (
                      <small>
                        Extraído do PDF · confiança{' '}
                        {item.extraction_confidence === 'high' ? 'alta' : 'baixa'} ·{' '}
                        {item.source_text}
                      </small>
                    )}
                    <span>
                      {item.request
                        ? `Comparada com: ${item.request.description} · ${item.request.customer_name} · pedido ${item.request.quantity}`
                        : 'Correspondência incerta; revisar sem criar equivalência automática.'}
                    </span>
                    {item.commercialDifference && (
                      <strong>Aviso comercial: quantidade diferente da solicitação.</strong>
                    )}
                    <span>Decisão atual: {item.decision}</span>
                    {item.decision === 'corrected' && (
                      <span>
                        Correção registrada: {item.corrected_description || item.description} · qtd.{' '}
                        {item.corrected_quantity ?? item.quantity ?? '—'} · unitário{' '}
                        {item.corrected_unit_price ?? item.unit_price ?? '—'}
                      </span>
                    )}
                    {item.decision === 'pending' && (
                      <div className="budget-decision">
                        <input
                          aria-label="Justificativa comercial"
                          placeholder="Justificativa obrigatória"
                          value={reasons[item.id] || ''}
                          onChange={(event) =>
                            setReasons({ ...reasons, [item.id]: event.target.value })
                          }
                        />
                        <button
                          className="secondary"
                          disabled={busy || !reasons[item.id]?.trim()}
                          onClick={() => decide(item, 'accepted')}
                        >
                          Aceitar
                        </button>
                        <input
                          aria-label="Descrição corrigida"
                          placeholder="Descrição corrigida"
                          value={corrections[item.id]?.description || ''}
                          onChange={(event) =>
                            setCorrections({
                              ...corrections,
                              [item.id]: {
                                ...corrections[item.id],
                                description: event.target.value,
                              },
                            })
                          }
                        />
                        <input
                          aria-label="Quantidade corrigida"
                          type="number"
                          min="0.0001"
                          step="0.0001"
                          placeholder="Quantidade corrigida"
                          value={corrections[item.id]?.quantity || ''}
                          onChange={(event) =>
                            setCorrections({
                              ...corrections,
                              [item.id]: { ...corrections[item.id], quantity: event.target.value },
                            })
                          }
                        />
                        <input
                          aria-label="Preço unitário corrigido"
                          type="number"
                          min="0"
                          step="0.000001"
                          placeholder="Preço unitário corrigido"
                          value={corrections[item.id]?.unitPrice || ''}
                          onChange={(event) =>
                            setCorrections({
                              ...corrections,
                              [item.id]: { ...corrections[item.id], unitPrice: event.target.value },
                            })
                          }
                        />
                        <button
                          className="secondary"
                          disabled={
                            busy ||
                            !reasons[item.id]?.trim() ||
                            !Object.values(corrections[item.id] || {}).some((value) =>
                              String(value).trim(),
                            )
                          }
                          onClick={() => decide(item, 'corrected')}
                        >
                          Salvar correção
                        </button>
                        <button
                          className="secondary"
                          disabled={busy || !reasons[item.id]?.trim()}
                          onClick={() => decide(item, 'kept_pending')}
                        >
                          Manter pendente
                        </button>
                      </div>
                    )}
                    {item.decision_reason && <small>{item.decision_reason}</small>}
                  </article>
                ))}
              </div>
            </>
          )}
        </>
      )}
      {error && <p role="alert">{error}</p>}
    </section>
  );
}
