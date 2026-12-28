import { suggestSplit } from '../domain/budgetComparison.js';
import { Button } from '@/components/ui/button.jsx';
import { Input } from '@/components/ui/input.jsx';
import { SelectField } from '@/components/ui/select-field.jsx';
import React, { useState } from 'react';
import { commercialDescription, budgetDescriptionDiffers } from '../domain/budgetIdentity.js';
import {
  budgetLineDifference,
  calculateBudgetLine,
  exactDecimalEqual,
  quantityDifference,
} from '../domain/budgetDecimals.js';

const qty = new Intl.NumberFormat('pt-BR', { maximumFractionDigits: 4 });
const money = new Intl.NumberFormat('pt-BR', {
  style: 'currency',
  currency: 'BRL',
  maximumFractionDigits: 6,
});
const show = (formatter, value) => (value == null || value === '' ? '—' : formatter.format(value));

export default function BudgetConfirmation({
  candidate,
  requests,
  busy,
  onConfirm,
  manual = false,
}) {
  const [chosen, setRequestId] = useState(null);
  const requestId = chosen ?? candidate.matched_request_id ?? candidate.suggestedRequest?.id ?? '';
  const [distinct, setDistinct] = useState(false);
  const blocked = candidate.possibleDuplicate && !distinct;
  const [fields, setFields] = useState({
    supplierCode: candidate.supplierCode ?? candidate.supplier_code ?? '',
    description:
      candidate.corrected_description ?? commercialDescription(candidate.description) ?? '',
    quantity: candidate.corrected_quantity ?? candidate.quantity ?? '',
    unitPrice: candidate.corrected_unit_price ?? candidate.unitPrice ?? candidate.unit_price ?? '',
    lineTotal: candidate.lineTotal ?? candidate.line_total ?? '',
  });
  const [custom, setCustom] = useState(null);
  const splitMode = candidate.alternatives?.length > 1 && chosen === null;
  const suggested = splitMode ? suggestSplit(fields.quantity, candidate.alternatives) : [];
  const parts = suggested
    .map((p) => ({ ...p, quantity: Number(custom?.[p.requestId] ?? p.quantity) }))
    .filter((p) => p.quantity > 0);
  const remaining = Number(fields.quantity) - parts.reduce((n, p) => n + p.quantity, 0);
  const valid = splitMode ? parts.length > 0 && remaining >= 0 : !!requestId;
  const related = requests.find((row) => row.id === requestId);
  const calculatedTotal = calculateBudgetLine(fields.quantity, fields.unitPrice);
  const totalDifference = budgetLineDifference(fields.quantity, fields.unitPrice, fields.lineTotal);
  const confidence = {
    high: 'alta',
    medium: 'moderada',
    low: 'baixa',
    ambiguous: 'ambígua',
    none: 'sem sugestão',
  };
  const confidenceTone = {
    high: 'bg-emerald-50 text-emerald-800',
    medium: 'bg-sky-50 text-sky-800',
    low: 'bg-amber-50 text-amber-900',
    ambiguous: 'bg-amber-50 text-amber-900',
    none: 'bg-slate-100 text-slate-700',
  };
  const differences = related
    ? [
        fields.quantity !== '' && quantityDifference(fields.quantity, related.quantity)
          ? `Quantidade solicitada: ${qty.format(related.quantity)}`
          : null,
        fields.unitPrice !== '' &&
        related.quoted_unit_price != null &&
        !exactDecimalEqual(fields.unitPrice, related.quoted_unit_price)
          ? `Preço informado por Vendas: ${money.format(related.quoted_unit_price)}`
          : null,
        budgetDescriptionDiffers(fields.description, related.description, fields.supplierCode)
          ? 'Descrição diferente'
          : null,
      ].filter(Boolean)
    : [];
  function editField(key, event) {
    if (key === 'description' || key === 'supplierCode') setRequestId('');
    setFields((current) => ({ ...current, [key]: event.target.value }));
  }
  return (
    <form
      className="grid min-w-0 gap-2 rounded-xl border border-slate-200 bg-white p-3 shadow-sm [overflow-wrap:anywhere]"
      onSubmit={(event) => {
        event.preventDefault();
        if (!blocked && valid && splitMode && fields.description.trim())
          onConfirm(candidate, parts[0].requestId, { ...fields, splits: parts });
        else if (!blocked && related && fields.description.trim())
          onConfirm(candidate, related.id, fields);
      }}
    >
      {!manual && (
        <div className="grid gap-3">
          <div className="flex flex-wrap items-start justify-between gap-2">
            <div className="grid min-w-0 gap-1">
              <span className="text-xs font-semibold uppercase tracking-wide text-slate-500">
                Linha do orçamento
              </span>
              <strong className="text-base leading-snug text-slate-900">
                {fields.description || 'Descrição não identificada'}
              </strong>
              <span className="text-xs text-slate-600">
                {candidate.description && candidate.description !== fields.description && (
                  <span className="block">Original do PDF · {candidate.description}</span>
                )}
                Código do fornecedor: {fields.supplierCode || 'não informado'}
              </span>
            </div>
            {candidate.matchConfidence && (
              <span
                className={`rounded-full px-2.5 py-1 text-xs font-semibold ${confidenceTone[candidate.matchConfidence]}`}
              >
                {candidate.sameProduct
                  ? 'Rateio sugerido'
                  : candidate.matchConfidence === 'none'
                    ? candidate.alternatives?.length === 0
                      ? 'Produto sem solicitação'
                      : 'Revisão necessária'
                    : 'Sugestão ' + confidence[candidate.matchConfidence]}
              </span>
            )}
          </div>
          <dl className="grid grid-cols-2 gap-2 sm:grid-cols-4">
            {[
              ['Quantidade', show(qty, fields.quantity)],
              ['Valor unitário', show(money, fields.unitPrice)],
              [
                candidate.totalKind === 'subtotal' ? 'Subtotal' : 'Total no PDF',
                show(money, fields.lineTotal),
              ],
              ['Total calculado', calculatedTotal == null ? '—' : money.format(calculatedTotal)],
            ].map(([label, value]) => (
              <div
                key={label}
                className="grid content-start gap-1 rounded-lg bg-slate-50 px-3 py-2"
              >
                <dt className="text-[11px] font-medium text-slate-500">{label}</dt>
                <dd className="m-0 break-words text-sm font-semibold text-slate-900">{value}</dd>
              </div>
            ))}
          </dl>
          {calculatedTotal != null && fields.lineTotal !== '' && totalDifference !== '0.00' && (
            <p
              className="m-0 rounded-lg bg-amber-50 px-3 py-2 text-xs text-amber-900"
              role="status"
            >
              Total do PDF difere do cálculo por R$ {totalDifference?.replace('.', ',')}. Confira a
              linha original.
            </p>
          )}
        </div>
      )}
      {(candidate.baseUnitPrice || candidate.ipiRate || candidate.icmsRate) && (
        <details className="text-sm text-slate-700">
          <summary>Base e impostos</summary>
          {candidate.baseUnitPrice &&
            `Unitário base ${show(money, candidate.baseUnitPrice)} · Unitário final ${show(money, candidate.unitPrice)} `}
          {candidate.ipiRate && ` IPI ${qty.format(candidate.ipiRate)}% `}
          {candidate.icmsRate && ` ICMS ${qty.format(candidate.icmsRate)}%`}
        </details>
      )}
      {!candidate.sameProduct && candidate.matchReason && (
        <p className="text-sm text-slate-700">{candidate.matchReason}</p>
      )}
      {candidate.possibleDuplicate && (
        <label>
          <input
            type="checkbox"
            checked={distinct}
            onChange={(event) => setDistinct(event.target.checked)}
          />{' '}
          Confirmo que esta é uma linha adicional à já cadastrada.
        </label>
      )}
      {!candidate.sameProduct && candidate.ambiguous && candidate.alternatives?.length > 0 && (
        <ul className="text-sm">
          {candidate.alternatives.map((row) => (
            <li key={row.id}>
              <button
                type="button"
                className="text-left underline"
                onClick={() => setRequestId(row.id)}
              >
                {row.description} · {row.customer_name} · Lote {row.batch_sequence} · {row.quantity}
              </button>
            </li>
          ))}
        </ul>
      )}
      {(candidate.matchConfidence === 'low' || (!candidate.sameProduct && candidate.ambiguous)) && (
        <p className="m-0 rounded-lg bg-amber-50 px-3 py-2 text-xs text-amber-900">
          {candidate.ambiguous
            ? splitMode
              ? 'Revise o rateio ou selecione uma solicitação.'
              : 'Selecione a solicitação manualmente.'
            : 'Confira referência, marca ou versão antes de confirmar.'}
        </p>
      )}
      {!!differences.length && (
        <div className="grid gap-1 rounded-lg border border-amber-200 bg-amber-50 px-3 py-2 text-xs text-amber-950">
          <strong>Confira diferenças em relação à solicitação</strong>
          <ul className="m-0 list-disc pl-4">
            {differences.map((difference) => (
              <li key={difference}>{difference}</li>
            ))}
          </ul>
        </div>
      )}
      {!!candidate.warnings?.length && (
        <div className="grid gap-1 rounded-lg border border-amber-200 bg-amber-50 px-3 py-2 text-xs text-amber-950">
          <strong>Confira os dados extraídos</strong>
          <ul className="m-0 list-disc pl-4">
            {candidate.warnings.map((warning) => (
              <li key={warning}>{warning}</li>
            ))}
          </ul>
        </div>
      )}
      {(candidate.rawText || candidate.source_text) && (
        <details className="rounded-lg border border-slate-200 px-3 py-2 text-xs">
          <summary className="cursor-pointer font-medium text-slate-700">
            Ver trecho original do PDF
          </summary>
          <p className="mb-0 mt-2 whitespace-pre-wrap text-slate-600">
            {candidate.rawText || candidate.source_text}
          </p>
        </details>
      )}
      <details open={manual || undefined} className="rounded-lg border border-slate-200 px-3 py-2">
        {!manual && (
          <summary className="cursor-pointer text-xs font-semibold text-slate-700">
            Revisar ou corrigir dados
          </summary>
        )}
        {manual && (
          <summary className="cursor-pointer text-xs font-semibold text-slate-700">
            Dados do produto
          </summary>
        )}
        <div className="mt-2 grid gap-2 sm:grid-cols-3">
          <label className="grid min-w-0 gap-1">
            Descrição
            <Input
              value={fields.description}
              onChange={(event) => editField('description', event)}
            />
          </label>
          <label className="grid min-w-0 gap-1">
            Código do fornecedor
            <Input
              value={fields.supplierCode}
              onChange={(event) => editField('supplierCode', event)}
            />
          </label>
          <label className="grid min-w-0 gap-1">
            Quantidade
            <Input
              type="number"
              min="0.0001"
              step="0.0001"
              value={fields.quantity}
              onChange={(event) => editField('quantity', event)}
            />
          </label>
          <label className="grid min-w-0 gap-1">
            Valor unitário
            <Input
              type="number"
              min="0"
              step="0.000001"
              value={fields.unitPrice}
              onChange={(event) => editField('unitPrice', event)}
            />
          </label>
          <label className="grid min-w-0 gap-1">
            Total
            <Input
              type="number"
              min="0"
              step="0.01"
              value={fields.lineTotal}
              onChange={(event) => editField('lineTotal', event)}
            />
          </label>
        </div>
      </details>
      {candidate.alternatives?.length === 0 && (
        <p className="text-sm">Sem solicitação compatível no lote.</p>
      )}
      {candidate.alternatives?.length > 1 && (
        <fieldset className="grid gap-2 text-sm">
          <legend className="font-semibold">
            Rateio por prioridade · revise antes de confirmar
          </legend>
          {!splitMode ? (
            <Button type="button" onClick={() => setRequestId(null)}>
              Usar rateio
            </Button>
          ) : (
            suggested.map((part) => {
              const row = candidate.alternatives.find((r) => r.id === part.requestId);
              return (
                <label key={row.id} className="grid grid-cols-[1fr_6rem] items-center gap-2">
                  Lote {row.batch_sequence} · {row.customer_name} · {row.description} · solicitado{' '}
                  {row.quantity}
                  <Input
                    type="number"
                    min="0"
                    max={row.quantity - Number(row.alreadyQuoted ?? 0)}
                    step="1"
                    value={custom?.[row.id] ?? part.quantity}
                    onChange={(e) => setCustom({ ...custom, [row.id]: e.target.value })}
                  />
                </label>
              );
            })
          )}
          {splitMode && (
            <span>
              Sem rateio · {remaining} {candidate.unit || 'unidades'}
            </span>
          )}
        </fieldset>
      )}
      <div className="flex min-w-0 flex-col gap-3 border-t border-slate-200 pt-3 sm:flex-row sm:items-end">
        <div className="grid min-w-0 flex-1 gap-1">
          <span className="text-xs font-semibold text-slate-700">
            Vincular à solicitação de Vendas
          </span>
          <SelectField
            aria-label="Solicitação comparada"
            className="w-full min-w-0"
            value={requestId}
            onChange={(event) => setRequestId(event.target.value)}
          >
            <option value="">Selecione a solicitação</option>
            {requests.map((row) => (
              <option key={row.id} value={row.id}>
                {row.description} · {row.customer_name} · {row.quantity}
              </option>
            ))}
          </SelectField>
        </div>
        <Button type="submit" disabled={busy || blocked || !valid || !fields.description.trim()}>
          Confirmar
        </Button>
      </div>
    </form>
  );
}
