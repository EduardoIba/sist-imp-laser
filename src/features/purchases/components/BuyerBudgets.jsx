import { Button } from '@/components/ui/button.jsx';
import { Input } from '@/components/ui/input.jsx';
import { SelectField } from '@/components/ui/select-field.jsx';
import { SonnerAlert } from '@/components/ui/sonner-alert.jsx';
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
          <h2 className="text-lg font-semibold">Orçamentos de fornecedor (PDF)</h2>
          <p className="muted">
            Revisão comercial separada da NF-e, da contagem física e dos saldos. Confira o PDF ao
            transcrever as linhas.
          </p>
        </div>
      </div>
      <form className="budget-upload" onSubmit={upload}>
        <label>
          Fornecedor
          <SelectField
            required
            value={supplierId}
            className="mt-1"
            onChange={(event) => {
              setSupplierId(event.target.value);
              setBatchId('');
            }}
          >
            <option value="">Selecione</option>
            {suppliers.length === 0 ? (
              <option value="__no_suppliers__" disabled>
                Nenhum fornecedor ativo disponível
              </option>
            ) : (
              suppliers.map((row) => (
                <option key={row.id} value={row.id}>
                  {row.trade_name || row.legal_name}
                </option>
              ))
            )}
          </SelectField>
        </label>
        <label>
          Lote relacionado (opcional)
          <SelectField value={batchId} onChange={(event) => setBatchId(event.target.value)} className="mt-1">
            <option value="">Sem vínculo com lote</option>
            {supplierLots.length === 0 ? (
              <option value="__no_supplier_lots__" disabled>
                Nenhum lote disponível para este fornecedor
              </option>
            ) : (
              supplierLots.map((row) => (
                <option key={row.batch_id} value={row.batch_id}>
                  Lote · {row.created_at.slice(0, 10)} · {row.supplier_name}
                </option>
              ))
            )}
          </SelectField>
        </label>
        <label className="budgetPdfField">
          PDF
          <span className="budgetPdfControl">
            <Input
              type="file"
              className="budgetPdfInput"
              accept="application/pdf,.pdf"
              aria-label="Arquivo PDF do orçamento"
              onChange={(event) => preparePdf(event.target.files?.[0] || null)}
            />
            <span className="budgetPdfAction" aria-hidden="true">
              Selecionar PDF
            </span>
            <span className={`budgetPdfName${file ? ' hasFile' : ''}`} aria-live="polite">
              {file?.name || 'Selecione arquivo PDF'}
            </span>
          </span>
        </label>
        <Button className="primary mt-4" disabled={busy || extracting || !supplierId || !file}>
          Anexar orçamento
        </Button>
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
            <SelectField value={activeBudget} onChange={(event) => setActiveBudget(event.target.value)}>
              {budgets.map((row) => (
                <option key={row.id} value={row.id}>
                  {row.supplier_name} · {new Date(row.created_at).toLocaleDateString('pt-BR')} ·{' '}
                  {row.original_filename}
                </option>
              ))}
            </SelectField>
          </label>
          {selected && (
            <>
              <Button className="secondary" onClick={() => openPdf(selected)}>
                Abrir PDF original
              </Button>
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
                      <Button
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
                      </Button>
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
                  <Input
                    value={line.code}
                    onChange={(event) => setLine({ ...line, code: event.target.value })}
                  />
                </label>
                <label>
                  Descrição
                  <Input
                    required
                    value={line.description}
                    onChange={(event) => setLine({ ...line, description: event.target.value })}
                  />
                </label>
                <label>
                  Quantidade
                  <Input
                    type="number"
                    min="0.0001"
                    step="0.0001"
                    value={line.quantity}
                    onChange={(event) => setLine({ ...line, quantity: event.target.value })}
                  />
                </label>
                <label>
                  Preço unitário
                  <Input
                    type="number"
                    min="0"
                    step="0.000001"
                    value={line.unitPrice}
                    onChange={(event) => setLine({ ...line, unitPrice: event.target.value })}
                  />
                </label>
                <label>
                  Total
                  <Input
                    type="number"
                    min="0"
                    step="0.01"
                    value={line.total}
                    onChange={(event) => setLine({ ...line, total: event.target.value })}
                  />
                </label>
                <label>
                  Solicitação comparada
                  <SelectField
                    value={line.requestId}
                    onChange={(event) => setLine({ ...line, requestId: event.target.value })}
                  >
                    <option value="">Correspondência incerta / sem vínculo</option>
                    {matchedRequests.map((row) => (
                      <option key={row.id} value={row.id}>
                        {row.description} · {row.customer_name} · {row.quantity}
                      </option>
                    ))}
                  </SelectField>
                </label>
                <Button className="primary" disabled={busy}>
                  Salvar linha revisada
                </Button>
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
                        <Input
                          aria-label="Justificativa comercial"
                          placeholder="Justificativa obrigatória"
                          value={reasons[item.id] || ''}
                          onChange={(event) =>
                            setReasons({ ...reasons, [item.id]: event.target.value })
                          }
                        />
                        <Button
                          className="secondary"
                          disabled={busy || !reasons[item.id]?.trim()}
                          onClick={() => decide(item, 'accepted')}
                        >
                          Aceitar
                        </Button>
                        <Input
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
                        <Input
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
                        <Input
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
                        <Button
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
                        </Button>
                        <Button
                          className="secondary"
                          disabled={busy || !reasons[item.id]?.trim()}
                          onClick={() => decide(item, 'kept_pending')}
                        >
                          Manter pendente
                        </Button>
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
      {error && <SonnerAlert message={error} />}
    </section>
  );
}
