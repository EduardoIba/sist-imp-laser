import { Dialog, DialogContent, DialogDescription, DialogTitle } from '@/components/ui/dialog.jsx';
import {
  groupExceptions,
  inspectPlan,
  physicalValid,
  unitary,
} from '../../../domain/inspectionPlan.js';
import Exceptions from './Exceptions.jsx';
import { Button } from '@/components/ui/button.jsx';
import { Input } from '@/components/ui/input.jsx';
import { SelectField } from '@/components/ui/select-field.jsx';
import { Disclosure } from '@/components/ui/disclosure.jsx';
import { productRecognitionLabel } from '@/shared/domain/productIdentity.js';
import React from 'react';
import { ChevronDown, Download } from 'lucide-react';
import Badge from '../../shared/reports/components/Badge.jsx';
import Stat from '../../shared/reports/components/Stat.jsx';
import { noteLabel } from '../../../domain/receivingReports.js';
import { localCandidates, physicalBalance, number } from '../../../domain/receivingWorkflow.js';
import Distribution from './Distribution.jsx';
import ReceivingPageHeader from '../../../layout/ReceivingPageHeader.jsx';

const cardClassName =
  'min-w-0 rounded-[14px] bg-white p-[22px] px-6 max-[1100px]:p-[18px] max-[640px]:p-[14px]';
const primaryButtonClassName =
  'inline-flex min-h-[42px] items-center justify-center gap-[7px] rounded-[9px] border border-[#146fe5] bg-[#146fe5] px-4 py-3 text-[13px] font-semibold leading-[1.2] text-white hover:bg-[#095ecb]';
const secondaryButtonClassName =
  'inline-flex min-h-[42px] items-center justify-center gap-[7px] rounded-[9px] border border-transparent bg-white px-4 py-3 text-[13px] font-semibold leading-[1.2] text-[#172640] hover:bg-[#eef3fb]';
const textButtonClassName =
  'inline-flex items-center justify-center gap-[7px] border-0 bg-transparent px-0 py-[5px] text-[13px] font-semibold leading-[1.2] text-[#075fcf] hover:underline';
const controlClassName =
  'min-h-[42px] min-w-0 max-w-full rounded-[7px] border border-transparent bg-[#eef3fb] px-[11px] py-[10px] text-[13px] text-[#172640] placeholder:text-[#657c9a]';

export default function Inspection({
  note,
  items,
  products,
  pending,
  rows,
  alerts,
  busy,
  change,
  review,
  setReview,
  save,
  download,
  userId,
}) {
  const completed = note.status === 'received' || note.inspection?.status === 'completed';
  const locked =
    !completed &&
    note.inspection?.inspector_id &&
    userId &&
    note.inspection.inspector_id !== userId &&
    !note.canOverride;
  const readOnly = completed || locked;
  const {
    rows: suggested,
    issues,
    estimate,
  } = inspectPlan(
    items,
    completed ? (note.inspection?.confirmed_plan?.balances ?? []) : pending,
    products,
    note.supplier_id,
    completed ? rows : null,
  );
  const confirmation =
    review && inspectPlan(items, review.balances, products, note.supplier_id, review.rows);
  const definitions = new Map(products.map((product) => [product.id, product]));
  const mismatch = (item) => {
    const product = definitions.get(item.productId);
    return (
      (item.productId && item.productId !== item.product_id) ||
      (product &&
        (Number(product.package_quantity ?? 1) !== 1 ||
          product.unit.trim().toUpperCase() !== item.unit.trim().toUpperCase())) ||
      (physicalValid(item.received, item.unit) &&
        Number(item.received) !== Number(item.invoiced_quantity))
    );
  };

  const invoiceAlerts = alerts.filter((row) => row.invoice_id === note.id);
  const groups = groupExceptions(items, issues, completed ? invoiceAlerts : [], suggested);
  const reviewGroups =
    confirmation && groupExceptions(items, confirmation.issues, review.alerts, confirmation.rows);
  const label = (item, prefix) => prefix + ' — ' + item.description;
  return (
    <>
      <ReceivingPageHeader
        title="Conferência de NF-e"
        description="Conferência física, cruzamento com solicitações e distribuição por prioridade."
      />
      <section
        className={`${cardClassName} grid grid-cols-[1fr_0.85fr_1.65fr_auto] items-center gap-[15px] max-[860px]:grid-cols-2 max-[640px]:grid-cols-1`}
      >
        <div className="min-w-0">
          <span className="mb-1.5 block text-[10px] font-bold uppercase text-[#586e8d]">
            Fornecedor
          </span>
          <strong className="block text-base">{note.supplierName}</strong>
        </div>
        <div className="min-w-0">
          <span className="mb-1.5 block text-[10px] font-bold uppercase text-[#586e8d]">
            Nota fiscal
          </span>
          <strong className="block text-base">{noteLabel(note)}</strong>
        </div>
        <div className="min-w-0">
          <span className="mb-1.5 block text-[10px] font-bold uppercase text-[#586e8d]">
            Chave de acesso
          </span>
          <code className="block break-all font-mono text-xs leading-[1.4]">{note.access_key}</code>
        </div>
        <div className="grid justify-items-start gap-1">
          <Badge tone="success">{completed ? 'Finalizada' : 'XML carregado'}</Badge>
          <Button className={textButtonClassName} onClick={download} disabled={busy}>
            <Download size={14} /> Baixar XML
          </Button>
        </div>
      </section>
      {completed && (
        <p role="status">
          Esta NF-e já foi conferida e finalizada. Disponível apenas para consulta.
        </p>
      )}
      {locked && (
        <div className="mt-[18px] rounded-lg bg-[#e7effe] px-4 py-[13px] text-[13px] text-[#234f90]">
          Esta conferência está atribuída a outro usuário. A visualização está disponível.
        </div>
      )}
      <div className="my-4 grid grid-cols-4 gap-4 max-[640px]:grid-cols-2 max-[640px]:gap-2">
        <Stat label="Itens na NF-e" value={items.length} />
        <Stat
          label="Unidades recebidas"
          value={number.format(
            items.reduce((total, item) => total + (Number(item.received) || 0), 0),
          )}
        />
        <Stat label="Itens com pendências" value={groups.length} />
        <Stat
          label={
            completed
              ? 'Solicitações atendidas'
              : estimate
                ? 'Solicitações previstas'
                : 'Solicitações na prévia'
          }
          value={new Set(suggested.map((row) => row.purchase_request_id)).size}
        />
      </div>
      <form
        onSubmit={(event) => {
          event.preventDefault();
          save(event.nativeEvent.submitter?.value === 'finalize');
        }}
        noValidate
      >
        <div className="grid grid-cols-[minmax(0,1.75fr)_minmax(250px,1fr)] items-start gap-4 max-[1100px]:grid-cols-[minmax(0,1fr)_minmax(215px,0.65fr)] max-[860px]:grid-cols-1">
          <section className={`${cardClassName} min-w-0`}>
            <h2 className="mb-[14px] text-[17px] tracking-[-0.015em]">Produtos da NF-e</h2>
            <div className="grid grid-cols-[minmax(0,1fr)_55px_84px_75px] items-center gap-2 rounded-md bg-[#eef3fb] p-[9px] text-[10px] font-bold uppercase text-[#586e8d] max-[1100px]:grid-cols-[minmax(0,1fr)_36px_65px_63px] max-[640px]:grid-cols-[minmax(0,1fr)_34px_61px_58px] max-[640px]:gap-1">
              <span>Produto</span>
              <span>NF-e</span>
              <span>Conferido</span>
              <span>Status</span>
            </div>
            {items.map((item) => {
              const options = localCandidates(item, pending, note.supplier_id);
              const balance = physicalBalance(item, suggested);
              const stale = item.localRequests.filter(
                (id) => !options.some((r) => r.request_id === id),
              );
              const known = physicalValid(item.received, item.unit);
              const difference = known
                ? Math.round((Number(item.received) - Number(item.invoiced_quantity)) * 10000) /
                  10000
                : 0;
              return (
                <article
                  className="border-b border-[#edf2f9] px-[9px] py-2.5 last:border-0"
                  key={item.id}
                >
                  <div className="grid grid-cols-[minmax(0,1fr)_55px_84px_75px] items-center gap-2 max-[1100px]:grid-cols-[minmax(0,1fr)_36px_65px_63px] max-[640px]:grid-cols-[minmax(0,1fr)_34px_61px_58px] max-[640px]:gap-1">
                    <div className="min-w-0">
                      <strong className="text-[13px]">{item.description}</strong>
                      {productRecognitionLabel(item.description) && (
                        <small className="block text-[#586e8d]">
                          {productRecognitionLabel(item.description)} · confira no XML
                        </small>
                      )}
                      <small className="mt-[3px] block text-[11px] text-[#586e8d]">
                        Código fiscal: {item.supplier_product_code} · {item.unit}
                      </small>
                      <label className="mt-2 flex cursor-pointer items-center gap-1.5 text-xs font-medium text-[#075fcf]">
                        <input
                          type="checkbox"
                          className="size-4 shrink-0 accent-[#146fe5]"
                          disabled={busy || readOnly}
                          checked={item.previousReceived !== undefined}
                          aria-label={label(item, 'Confirmar quantidade')}
                          onChange={(event) => change(item.id, 'confirmed', event.target.checked)}
                        />
                        Confirmar
                      </label>
                    </div>
                    <strong className="text-[13px]">{number.format(item.invoiced_quantity)}</strong>
                    <Input
                      className="m-0 h-9 w-full min-w-0 rounded-[7px] border border-transparent bg-[#eef3fb] p-2 text-center text-[13px] text-[#172640]"
                      aria-label={label(item, 'Quantidade conferida')}
                      type="number"
                      min="0"
                      step={unitary(item.unit) ? 1 : 0.0001}
                      aria-invalid={item.received !== '' && !known}
                      inputMode={unitary(item.unit) ? 'numeric' : 'decimal'}
                      value={item.received}
                      placeholder="—"
                      disabled={busy}
                      readOnly={readOnly}
                      onChange={(event) => change(item.id, 'received', event.target.value)}
                    />
                    <Badge
                      tone={
                        !known
                          ? 'neutral'
                          : difference
                            ? 'danger'
                            : mismatch(item)
                              ? 'warning'
                              : 'success'
                      }
                    >
                      {!known
                        ? 'Pendente'
                        : difference
                          ? (difference > 0 ? 'Sobra ' : 'Falta ') +
                            number.format(Math.abs(difference))
                          : mismatch(item)
                            ? 'Revisar'
                            : 'OK'}
                    </Badge>
                  </div>
                  <div className="my-2 grid gap-1 text-xs text-[#34445b]">
                    {!item.productId && (
                      <strong>
                        {readOnly
                          ? item.localRequests.length
                            ? 'Vínculo restrito a esta nota'
                            : 'Produto sem vínculo'
                          : item.localRequests.length &&
                              balance > 0 &&
                              Number(item.received) <= Number(item.invoiced_quantity)
                            ? 'Saldo comprado insuficiente para o recebido.'
                            : item.localRequests.length && item.ambiguous
                              ? 'Vínculo selecionado para esta nota.'
                              : item.reason}
                      </strong>
                    )}
                    {!readOnly &&
                      item.ambiguous &&
                      options.map((row) => (
                        <label key={row.request_id} className="flex items-center gap-2 py-1">
                          <input
                            type="checkbox"
                            disabled={busy}
                            checked={item.localRequests.includes(row.request_id)}
                            onChange={(e) =>
                              change(
                                item.id,
                                'localRequests',
                                e.target.checked
                                  ? [...item.localRequests, row.request_id]
                                  : item.localRequests.filter((id) => id !== row.request_id),
                              )
                            }
                          />
                          Vincular · Lote {row.batch_sequence} · {row.customer_name} ·{' '}
                          {row.product_name} · {number.format(row.pending_quantity)} un.
                        </label>
                      ))}
                    {!readOnly && stale.length > 0 && (
                      <button
                        type="button"
                        disabled={busy}
                        onClick={() =>
                          change(
                            item.id,
                            'localRequests',
                            item.localRequests.filter((id) => !stale.includes(id)),
                          )
                        }
                      >
                        Compra sem saldo disponível · remover vínculo
                      </button>
                    )}
                    {balance > 0 && (
                      <span>
                        Saldo não distribuído · {number.format(balance)} {item.unit}
                      </span>
                    )}
                  </div>
                  <Disclosure>
                    <summary className="mt-[7px] inline-flex cursor-pointer items-center gap-0.5 text-[11px] text-[#586e8d]">
                      <ChevronDown size={13} /> Produto e observações
                    </summary>
                    <div className="grid grid-cols-2 gap-2.5 pt-2 max-[640px]:grid-cols-1">
                      <label className="grid min-w-0 gap-1.5 text-sm font-semibold text-[#34445b]">
                        Produto vinculado
                        <SelectField
                          className={controlClassName}
                          value={item.productId}
                          disabled={readOnly || busy}
                          onChange={(event) => change(item.id, 'productId', event.target.value)}
                        >
                          <option value="">Não identificado</option>
                          {item.productId && !definitions.has(item.productId) && (
                            <option value={item.productId}>Produto inativo</option>
                          )}
                          {products.map((product) => (
                            <option key={product.id} value={product.id}>
                              {product.name} · {product.unit}
                            </option>
                          ))}
                        </SelectField>
                      </label>
                      {item.productId && item.productId !== item.product_id && (
                        <label className="grid min-w-0 gap-1.5 text-sm font-semibold text-[#34445b]">
                          Decisão da substituição
                          <SelectField
                            className={controlClassName}
                            required
                            value={item.substitutionDecision || ''}
                            disabled={readOnly || busy}
                            onChange={(event) =>
                              change(item.id, 'substitutionDecision', event.target.value)
                            }
                          >
                            <option value="">Selecione uma decisão</option>
                            <option value="accepted">Aceitar e incluir na distribuição</option>
                            <option value="pending">Deixar pendente, sem distribuição</option>
                          </SelectField>
                        </label>
                      )}
                      <label className="grid min-w-0 gap-1.5 text-sm font-semibold text-[#34445b]">
                        {item.productId && item.productId !== item.product_id
                          ? 'Justificativa da substituição'
                          : 'Observações'}
                        <Input
                          className={controlClassName}
                          value={item.notes}
                          readOnly={readOnly}
                          disabled={busy}
                          onChange={(event) => change(item.id, 'notes', event.target.value)}
                        />
                      </label>
                    </div>
                  </Disclosure>
                </article>
              );
            })}
            {!items.length && (
              <p className="p-4 text-center text-[13px] text-[#586e8d]">
                Esta nota não contém itens para conferir.
              </p>
            )}
          </section>
          <div className="grid gap-3">
            <Distribution rows={suggested} completed={completed} estimate={estimate} />
            <Exceptions groups={groups} note={note} completed={completed} />
          </div>
        </div>
        {!readOnly && (
          <div className="mt-[17px] flex flex-wrap justify-end gap-2.5">
            <Button
              className={secondaryButtonClassName}
              value="draft"
              type="submit"
              disabled={busy}
            >
              Salvar rascunho
            </Button>
            <Button
              className={primaryButtonClassName}
              value="finalize"
              type="submit"
              disabled={busy || !items.length}
            >
              Finalizar conferência
            </Button>
          </div>
        )}
      </form>
      {confirmation && (
        <Dialog
          open
          onOpenChange={(open) => {
            if (!open) setReview(null);
          }}
        >
          <DialogContent className="max-h-[90vh] overflow-y-auto">
            <DialogTitle>Revisar conferência</DialogTitle>
            <DialogDescription>
              Confira os destinos e saldos antes de gravar. A finalização é definitiva.
            </DialogDescription>
            <Distribution rows={confirmation.rows} />
            <Exceptions groups={reviewGroups} note={note} />
            <div className="flex flex-wrap justify-end gap-2">
              <Button variant="outline" onClick={() => setReview(null)}>
                Cancelar
              </Button>
              <Button disabled={busy} onClick={() => save(true, review)}>
                {confirmation.issues.length || review.alerts.length
                  ? 'Finalizar mesmo assim'
                  : 'Confirmar finalização'}
              </Button>
            </div>
          </DialogContent>
        </Dialog>
      )}
    </>
  );
}
