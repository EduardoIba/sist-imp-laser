import { Button } from '@/components/ui/button.jsx';
import { Input } from '@/components/ui/input.jsx';
import { SelectField } from '@/components/ui/select-field.jsx';
import { SonnerAlert } from '@/components/ui/sonner-alert.jsx';
import React from 'react';
import BudgetConfirmation from './BudgetConfirmation.jsx';
import { useBuyerBudgets } from '../hooks/use-buyer-budgets.js';

export default function BuyerBudgets({ api, company }) {
  const {
    suppliers,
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
    error,
    busy,
    selected,
    supplierLots,
    matchedRequests,
    compared,
    missing,
    upload,
    confirmLine,
    openPdf,
    reprocessPdf,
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
          Lote relacionado
          <SelectField
            value={batchId}
            required
            onChange={(event) => setBatchId(event.target.value)}
            className="mt-1"
          >
            <option value="">Selecione o lote</option>
            {supplierLots.length === 0 ? (
              <option value="__no_supplier_lots__" disabled>
                Nenhum lote disponível para este fornecedor
              </option>
            ) : (
              supplierLots.map((row) => (
                <option key={row.batch_id} value={row.batch_id}>
                  Lote {row.batch_sequence ?? row.batch_id.slice(0, 8)} · {row.supplier_name} ·{' '}
                  {row.batch_status === 'confirmed' ? 'Fechado' : 'Aberto'}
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
              disabled={busy || extracting}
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
            <SelectField
              value={activeBudget}
              onChange={(event) => setActiveBudget(event.target.value)}
            >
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
              <Button
                className="secondary"
                type="button"
                disabled={busy || extracting}
                onClick={() => reprocessPdf(selected)}
              >
                Reler PDF original
              </Button>
              {selected.id === extractionBudgetId && extractedLines.length > 0 && (
                <section className="grid gap-2">
                  <h3>Produtos do PDF</h3>
                  {extractedLines.map((candidate) => (
                    <BudgetConfirmation
                      key={candidate.sourceKey}
                      candidate={candidate}
                      requests={matchedRequests}
                      busy={busy}
                      onConfirm={confirmLine}
                    />
                  ))}
                </section>
              )}
              <details className="rounded-lg border border-[#dce5f2] p-3">
                <summary className="cursor-pointer text-sm font-medium">
                  Adicionar linha manualmente
                </summary>
                <BudgetConfirmation
                  key={`${selected.id}:${selected.items?.length ?? 0}`}
                  candidate={{}}
                  requests={matchedRequests}
                  busy={busy}
                  onConfirm={confirmLine}
                  manual
                />
              </details>
              <div className="budget-review-list">
                {missing.map(({ request, quoted }) => (
                  <article key={request.id}>
                    <strong>{quoted ? 'Quantidade faltante' : 'Item sem linha vinculada'}</strong>
                    <span>
                      {request.description} · {request.customer_name} · pedido {request.quantity} ·
                      cotado {quoted}
                    </span>
                  </article>
                ))}
                {compared.map((item) =>
                  item.decision === 'pending' || item.decision === 'kept_pending' ? (
                    <BudgetConfirmation
                      key={item.id}
                      candidate={item}
                      requests={matchedRequests}
                      busy={busy}
                      onConfirm={confirmLine}
                    />
                  ) : (
                    <article key={item.id}>
                      <strong>
                        Linha {item.line_number}: {item.description}
                      </strong>
                      <span>
                        {item.supplier_code || 'Sem código'} · Qtd. {item.quantity ?? '—'} ·
                        Unitário {item.unit_price ?? '—'} · Total {item.line_total ?? '—'}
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
                          : item.matched_request_id
                            ? 'O vínculo registrado aponta para uma solicitação fora do lote ou indisponível para comparação.'
                            : 'Linha sem vínculo. Revise se é item adicional ou possível substituição.'}
                      </span>
                      {item.calculatedTotal != null && (
                        <small role="status">
                          Total calculado: {item.calculatedTotal} Â· DiferenÃ§a informativa (PDF -
                          calculado): {item.totalDifference}
                        </small>
                      )}
                      {item.descriptionDifference && (
                        <strong>Descrição diferente. Confira referência, modelo e cor.</strong>
                      )}
                      {item.commercialDifference && (
                        <strong>Aviso comercial: quantidade diferente da solicitação.</strong>
                      )}
                      {item.priceDifference && (
                        <strong>Preço unitário diferente do valor informado por Vendas.</strong>
                      )}
                      <span>Vínculo confirmado</span>
                      {item.decision === 'corrected' && (
                        <span>
                          Correção registrada: {item.corrected_description || item.description} ·
                          qtd. {item.corrected_quantity ?? item.quantity ?? '—'} · unitário{' '}
                          {item.corrected_unit_price ?? item.unit_price ?? '—'}
                        </span>
                      )}
                      {item.decision_reason && <small>{item.decision_reason}</small>}
                    </article>
                  ),
                )}
              </div>
            </>
          )}
        </>
      )}
      {error && <SonnerAlert message={error} />}
    </section>
  );
}
