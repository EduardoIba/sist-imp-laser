import { Button } from '@/components/ui/button.jsx';
import { Input } from '@/components/ui/input.jsx';
import { SelectField } from '@/components/ui/select-field.jsx';
import { SonnerAlert } from '@/components/ui/sonner-alert.jsx';
import React from 'react';
import BudgetConfirmation from './BudgetConfirmation.jsx';
import { useBuyerBudgets } from '../hooks/use-buyer-budgets.js';

const quantityFormat = new Intl.NumberFormat('pt-BR', { maximumFractionDigits: 4 });
const currencyFormat = new Intl.NumberFormat('pt-BR', {
  style: 'currency',
  currency: 'BRL',
  maximumFractionDigits: 6,
});
const formatValue = (formatter, value) =>
  value == null || value === '' ? '—' : formatter.format(value);

export default function BuyerBudgets({ api, company }) {
  const {
    suppliers,
    budgets,
    supplierId,
    setSupplierId,
    batchIds,
    setBatchIds,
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
    selectedRequests,
    matchedRequests,
    compared,
    missing,
    upload,
    confirmLine,
    openPdf,
    reprocessPdf,
  } = useBuyerBudgets(api, company.company_id);
  return (
    <section className="mb-5 rounded-[15px] border border-[#e6ebf2] bg-white p-[23px] shadow-[0_5px_20px_#233d6410]">
      <div className="mb-4 flex items-center justify-between gap-3">
        <div>
          <h2 className="m-0 text-[17px] font-semibold">Orçamentos de fornecedor (PDF)</h2>
          <p className="text-sm text-[#7c899c]">
            Revisão comercial separada da NF-e, da contagem física e dos saldos. Confira o PDF ao
            transcrever as linhas.
          </p>
        </div>
      </div>
      <form onSubmit={upload} className="flex flex-col gap-4">
        <div className="text-xs font-semibold text-[#53647c]">
          Fornecedor
          <SelectField
            required
            disabled={busy}
            value={supplierId}
            className="mt-1"
            onChange={(event) => {
              setSupplierId(event.target.value);
              setBatchIds([]);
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
        </div>
        <fieldset className="text-xs text-slate-700" disabled={busy || extracting}>
          <legend className="font-semibold">Lotes relacionados ({batchIds.length})</legend>
          <div className="mt-1 max-h-40 overflow-auto rounded-lg border border-slate-200 p-2">
            {!supplierLots.length && 'Nenhum lote disponível para este fornecedor'}
            {supplierLots.map((row) => (
              <label key={row.batch_id} className="flex items-center gap-2 py-1">
                <input
                  type="checkbox"
                  checked={batchIds.includes(row.batch_id)}
                  onChange={(e) =>
                    setBatchIds(
                      e.target.checked
                        ? [...batchIds, row.batch_id]
                        : batchIds.filter((id) => id !== row.batch_id),
                    )
                  }
                />
                Lote {row.batch_sequence ?? row.batch_id.slice(0, 8)} ·{' '}
                {row.batch_status === 'confirmed' ? 'Fechado' : 'Aberto'}
              </label>
            ))}
          </div>
        </fieldset>
        <div className="text-xs font-semibold text-[#53647c]">
          PDF
          <span className="relative mt-1 flex min-h-11 cursor-pointer items-center gap-3 overflow-hidden rounded-[9px] border border-[#d8e0eb] bg-white p-[5px] has-[:focus-visible]:border-[#176fe0] has-[:focus-visible]:outline has-[:focus-visible]:outline-[3px] has-[:focus-visible]:outline-[#176fe044] has-[:focus-visible]:outline-offset-1">
            <Input
              key={supplierId + batchIds}
              type="file"
              className="!absolute !inset-0 !z-[1] !m-0 !h-full !w-full !cursor-pointer !border-0 !p-0 !opacity-0"
              accept="application/pdf,.pdf"
              aria-label="Arquivo PDF do orçamento"
              disabled={busy || extracting}
              onChange={(event) => preparePdf(event.target.files?.[0] || null)}
            />
            <span
              className="shrink-0 rounded-md bg-[#edf3fa] px-3 py-[9px] text-[13px] font-semibold text-[#34445b]"
              aria-hidden="true"
            >
              Selecionar PDF
            </span>
            <span
              className={`min-w-0 overflow-hidden text-ellipsis whitespace-nowrap text-[13px] ${file ? 'text-[#34445b]' : 'text-[#7a889c]'}`}
              aria-live="polite"
            >
              {file?.name || 'Selecione arquivo PDF'}
            </span>
          </span>
        </div>
        <Button
          className="w-1/3 rounded-[10px] border border-[#176fe0] bg-[#176fe0] px-[17px] py-3 font-semibold text-white hover:bg-[#0f5cc2]"
          disabled={busy || extracting || !supplierId || !batchIds.length || !file}
        >
          Anexar orçamento
        </Button>
      </form>
      {extracting && (
        <p className="text-sm text-[#7c899c]" role="status">
          Lendo texto do PDF localmente…
        </p>
      )}
      {batchIds.length > 0 && (
        <details className="my-3 text-sm">
          <summary className="cursor-pointer">
            Solicitações dos lotes selecionados ({selectedRequests.length})
          </summary>
          {selectedRequests.map((r) => (
            <p key={r.id}>
              Lote {r.batch_sequence} · {r.customer_name} · {r.description} · {r.quantity} un.
            </p>
          ))}
        </details>
      )}
      {extractMessage && (
        <p className="text-sm text-[#7c899c]" role="status">
          {extractMessage}
        </p>
      )}
      {file && extractedLines.length > 0 && (
        <p className="text-sm text-[#7c899c]" role="status">
          {extractedLines.length} linha(s) candidata(s) encontradas. Anexe o PDF para revisar cada
          uma.
        </p>
      )}
      {budgets.length > 0 && (
        <div className="text-xs font-semibold text-[#53647c] mt-6 flex flex-col gap-2">
          <h2 className="m-0 text-[17px] font-semibold text-[#17243a]">Orçamento Anexado</h2>

          <SelectField
            disabled={busy}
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
          {selected && (
            <>
              <div className="flex gap-2">
                <Button
                  className="rounded-[10px] border border-[#d6deeb] bg-white px-[15px] py-[11px] text-[#34445b] hover:bg-white"
                  onClick={() => openPdf(selected)}
                >
                  Abrir PDF original
                </Button>
                <Button
                  className="rounded-[10px] border border-[#d6deeb] bg-white px-[15px] py-[11px] text-[#34445b] hover:bg-white"
                  type="button"
                  disabled={busy || extracting}
                  onClick={() => reprocessPdf(selected)}
                >
                  Reler PDF original
                </Button>
              </div>
              {selected.id === extractionBudgetId && extractedLines.length > 0 && (
                <section className="grid gap-3" aria-label="Linhas extraídas do orçamento">
                  <div className="flex flex-wrap items-end justify-between gap-2 border-b border-slate-200 pb-2">
                    <div>
                      <h3 className="m-0 text-base font-semibold text-slate-900">
                        Linhas extraídas do PDF
                      </h3>
                      <p className="m-0 mt-1 text-xs text-slate-600">
                        Revise valores e confirme o rateio entre as solicitações.
                      </p>
                    </div>
                    <span className="rounded-full bg-slate-100 px-2.5 py-1 text-xs font-semibold text-slate-700">
                      {extractedLines.length} {extractedLines.length === 1 ? 'linha' : 'linhas'}
                    </span>
                  </div>
                  {extractedLines.map((candidate) => (
                    <BudgetConfirmation
                      key={selected.id + candidate.sourceKey}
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

              {(missing.length > 0 || compared.length > 0) && (
                <div className="grid gap-5">
                  {missing.length > 0 && (
                    <section
                      className="grid gap-2"
                      aria-label="Solicitações com quantidade faltante"
                    >
                      <h2 className="m-0 text-[17px] font-semibold text-[#17243a]">
                        Quantidade ainda não cotada ({missing.length})
                      </h2>

                      {missing.map(({ request, quoted }) => (
                        <article
                          key={request.id}
                          className="grid gap-1 rounded-lg border border-amber-200 bg-amber-50 p-3 text-sm"
                        >
                          <strong className="text-amber-950">{request.description}</strong>
                          <span className="text-amber-900">
                            {request.customer_name} · solicitado{' '}
                            {formatValue(quantityFormat, request.quantity)} · cotado{' '}
                            {formatValue(quantityFormat, quoted)} · faltam{' '}
                            {formatValue(
                              quantityFormat,
                              Number((Number(request.quantity) - Number(quoted)).toFixed(4)),
                            )}
                          </span>
                        </article>
                      ))}
                    </section>
                  )}
                  {compared.length > 0 && (
                    <section className="grid gap-3 mt-2" aria-label="Linhas salvas do orçamento">
                      <h2 className="m-0 text-[17px] font-semibold text-[#17243a]">
                        Linhas do orçamento ({compared.length})
                      </h2>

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
                          <article
                            key={item.id}
                            className="grid gap-3 rounded-xl border border-slate-200 bg-white p-4 shadow-sm [overflow-wrap:anywhere]"
                          >
                            <div className="flex flex-wrap items-start justify-between gap-2">
                              <div className="grid min-w-0 gap-1">
                                <span className="text-xs font-semibold uppercase tracking-wide text-slate-500">
                                  Linha {item.line_number} · {item.supplier_code || 'sem código'}
                                </span>
                                <strong className="text-base font-semibold leading-snug text-slate-900">
                                  {item.corrected_description || item.description}
                                  {item.splits?.map((split) => (
                                    <small key={split.requestId} className="block font-normal">
                                      {
                                        matchedRequests.find((r) => r.id === split.requestId)
                                          ?.customer_name
                                      }{' '}
                                      · {split.quantity} cotadas
                                      {split.priceDifference && ' · preço diferente de Vendas'}
                                      {split.descriptionDifference && ' · descrição diferente'}
                                    </small>
                                  ))}
                                </strong>
                              </div>
                              <span className="rounded-full bg-emerald-50 px-2.5 py-1 text-xs font-semibold text-emerald-800">
                                {item.decision === 'corrected' ? 'Corrigida' : 'Confirmada'}
                              </span>
                            </div>
                            <dl className="grid grid-cols-2 gap-2 sm:grid-cols-4">
                              {[
                                [
                                  'Quantidade',
                                  formatValue(
                                    quantityFormat,
                                    item.corrected_quantity ?? item.quantity,
                                  ),
                                ],
                                [
                                  'Valor unitário',
                                  formatValue(
                                    currencyFormat,
                                    item.corrected_unit_price ?? item.unit_price,
                                  ),
                                ],
                                ['Total no PDF', formatValue(currencyFormat, item.line_total)],
                                [
                                  'Total calculado',
                                  formatValue(currencyFormat, item.calculatedTotal),
                                ],
                              ].map(([label, value]) => (
                                <div
                                  key={label}
                                  className="grid content-start gap-1 rounded-lg bg-slate-50 px-3 py-2"
                                >
                                  <dt className="text-[11px] font-medium text-slate-500">
                                    {label}
                                  </dt>
                                  <dd className="m-0 break-words text-sm font-semibold text-slate-900">
                                    {value}
                                  </dd>
                                </div>
                              ))}
                            </dl>
                            <div className="grid gap-1 rounded-lg bg-slate-50 px-3 py-2 text-xs text-slate-700">
                              <strong className="text-slate-900">Solicitação vinculada</strong>
                              <span>
                                {item.request
                                  ? `${item.request.description} · ${item.request.customer_name} · pedido ${item.request.quantity}`
                                  : item.matched_request_id
                                    ? 'Solicitação original fora do lote ou indisponível para comparação.'
                                    : 'Sem vínculo. Linha pode ser item adicional ou substituição.'}
                              </span>
                            </div>
                            {(item.pdfTotalDifference ||
                              item.descriptionDifference ||
                              item.commercialDifference ||
                              item.priceDifference) && (
                              <div className="grid gap-1 rounded-lg border border-amber-200 bg-amber-50 px-3 py-2 text-xs text-amber-950">
                                <strong>Itens para conferir</strong>
                                {item.pdfTotalDifference && (
                                  <span>
                                    Total do PDF difere do total calculado em{' '}
                                    {formatValue(currencyFormat, item.totalDifference)}.
                                  </span>
                                )}
                                {item.descriptionDifference && (
                                  <span>
                                    Descrição diferente da solicitação; confira referência, modelo e
                                    cor.
                                  </span>
                                )}
                                {item.commercialDifference && (
                                  <span>Quantidade cotada diferente da solicitação.</span>
                                )}
                                {item.priceDifference && (
                                  <span>
                                    Preço unitário diferente do valor informado por Vendas.
                                  </span>
                                )}
                              </div>
                            )}
                            {item.decision === 'corrected' && item.decision_reason && (
                              <p className="m-0 text-xs text-slate-600">
                                Correção registrada: {item.decision_reason}
                              </p>
                            )}
                            {item.manualSource && (
                              <details className="text-sm">
                                <summary>
                                  Correspondência com linha manual na releitura · página{' '}
                                  {item.manualSource.pageNumber}
                                </summary>
                                <p className="whitespace-pre-wrap">{item.manualSource.rawText}</p>
                              </details>
                            )}
                            {item.source_text && (
                              <details className="rounded-lg border border-slate-200 px-3 py-2 text-xs">
                                <summary className="cursor-pointer font-medium text-slate-700">
                                  Ver trecho original do PDF · confiança{' '}
                                  {item.extraction_confidence === 'high'
                                    ? 'alta'
                                    : item.extraction_confidence === 'medium'
                                      ? 'moderada'
                                      : 'baixa'}
                                </summary>
                                <p className="mb-0 mt-2 whitespace-pre-wrap text-slate-600">
                                  {item.source_text}
                                </p>
                              </details>
                            )}
                          </article>
                        ),
                      )}
                    </section>
                  )}
                </div>
              )}
            </>
          )}
        </div>
      )}
      {error && <SonnerAlert message={error} />}
    </section>
  );
}
