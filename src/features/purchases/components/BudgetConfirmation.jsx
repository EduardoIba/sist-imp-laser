import { Button } from '@/components/ui/button.jsx';
import { Input } from '@/components/ui/input.jsx';
import { SelectField } from '@/components/ui/select-field.jsx';
import React, { useState } from 'react';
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
  const [requestId, setRequestId] = useState(
    candidate.matched_request_id || candidate.suggestedRequest?.id || '',
  );
  const [fields, setFields] = useState({
    supplierCode: candidate.supplierCode ?? candidate.supplier_code ?? '',
    description: candidate.corrected_description ?? candidate.description ?? '',
    quantity: candidate.corrected_quantity ?? candidate.quantity ?? '',
    unitPrice: candidate.corrected_unit_price ?? candidate.unitPrice ?? candidate.unit_price ?? '',
    lineTotal: candidate.lineTotal ?? candidate.line_total ?? '',
  });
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
        fields.description.trim().toLocaleLowerCase('pt-BR') !==
        related.description.trim().toLocaleLowerCase('pt-BR')
          ? 'Descrição diferente'
          : null,
      ].filter(Boolean)
    : [];
  function editField(key, event) {
    setFields((current) => ({ ...current, [key]: event.target.value }));
  }
  return (
    <form
      className="grid min-w-0 gap-2 rounded-lg border border-[#dce5f2] p-3 [overflow-wrap:anywhere]"
      onSubmit={(event) => {
        event.preventDefault();
        if (related && fields.description.trim()) onConfirm(candidate, related.id, fields);
      }}
    >
      {!manual && (
        <div className="grid gap-1">
          <strong>{fields.description}</strong>
          <span>
            Cód. {fields.supplierCode || '—'} · Qtd. {show(qty, fields.quantity)} · Unit.{' '}
            {show(money, fields.unitPrice)} ·{' '}
            {candidate.totalKind === 'subtotal' ? 'Subtotal' : 'Total'}{' '}
            {show(money, fields.lineTotal)}
          </span>
          {calculatedTotal != null && fields.lineTotal !== '' && (
            <small role="status">
              MultiplicaÃ§Ã£o exibida: R$ {calculatedTotal.replace('.', ',')} Â· DiferenÃ§a PDF
              menos cÃ¡lculo: R$ {totalDifference?.replace('.', ',')}
            </small>
          )}
          {candidate.matchConfidence && (
            <small>Correspondência {confidence[candidate.matchConfidence]}</small>
          )}
        </div>
      )}
      {(candidate.matchConfidence === 'low' || candidate.ambiguous) && (
        <small className="text-amber-900">
          Confira referência, marca ou versão antes de confirmar.
        </small>
      )}
      {!!differences.length && <small className="text-amber-900">{differences.join(' · ')}</small>}
      {candidate.warnings?.map((warning) => (
        <small key={warning} className="text-amber-900">
          {warning}
        </small>
      ))}
      {(candidate.rawText || candidate.source_text) && (
        <details className="text-xs">
          <summary className="cursor-pointer">Linha original do PDF</summary>
          <p className="mt-1 whitespace-pre-wrap">{candidate.rawText || candidate.source_text}</p>
        </details>
      )}
      <details open={manual || undefined}>
        {!manual && <summary className="cursor-pointer text-xs">Editar dados extraídos</summary>}
        {manual && <summary className="cursor-pointer text-xs">Dados do produto</summary>}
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
      <div className="flex min-w-0 flex-wrap items-end gap-2">
        <div className="grid min-w-0 flex-1 gap-1">
          <span className="text-xs">Solicitação comparada</span>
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
        <Button type="submit" disabled={busy || !related || !fields.description.trim()}>
          Confirmar
        </Button>
      </div>
    </form>
  );
}
