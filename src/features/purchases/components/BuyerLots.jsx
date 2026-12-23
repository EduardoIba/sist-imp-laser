import ClosedLot from './ClosedLot.jsx';
import BuyerReceivingAlerts from '../../receiving/components/BuyerReceivingAlerts.jsx';
import { readPages } from '../../receiving/workspace/pagination.js';
import OrderMessages from './OrderMessages.jsx';
import { quoteMessage, availableBalance } from '../domain/quoteMessage.js';
import { Reservation, PurchaseFollowup, pendingPurchase } from './PurchaseFollowup.jsx';
import { useSectorFilter } from '@/features/navigation/use-sector-filter.js';
import { Button } from '@/components/ui/button.jsx';
import { Input } from '@/components/ui/input.jsx';
import { SelectField } from '@/components/ui/select-field.jsx';
import { useConfirm } from '@/components/ui/confirm-provider.jsx';
import { normalizeProductText, productRecognitionLabel } from '@/shared/domain/productIdentity.js';
import CompanyHistory from './CompanyHistory.jsx';
import React, { useEffect, useState, useRef } from 'react';
import { useBuyerLots } from '../hooks/use-buyer-lots.js';
import { formatSellerMoney, groupSellerRequests } from '../domain/sellerSubmissions.js';
import { validatePurchase } from '../domain/companyPurchase.js';
import { repairMojibake } from '@/shared/text/repairMojibake.js';

const currency = (amount) => 'R$ ' + amount.replace('.', ',');
function storedPurchase(key) {
  try {
    return JSON.parse(sessionStorage.getItem(key));
  } catch {
    return null;
  }
}
function PurchaseEntryForm({ row, pending, busy, register, storageKey }) {
  const [retry, setRetry] = useState(() => storedPurchase(storageKey));
  const guard = useRef(false);
  const [sending, setSending] = useState(false);

  const [quantity, setQuantity] = useState(retry?.purchased_quantity ?? '');
  const [price, setPrice] = useState(String(retry?.paid_unit_price ?? row.reservation_price ?? ''));
  const [quick, setQuick] = useState(false);
  const [editing, setEditing] = useState(Boolean(retry));
  const reference = String(row.quoted_unit_price ?? '');
  const hasPrice = !validatePurchase('1', reference, 1).error;

  const confirm = useConfirm();
  const [error, setError] = useState('');
  return (
    <form
      noValidate
      className="flex flex-wrap items-end gap-3"
      onSubmit={async (event) => {
        event.preventDefault();
        if (guard.current || busy) return;
        guard.current = true;
        try {
          const {
            error,
            total,
            price: paid,
          } = validatePurchase(quantity, price, retry ? Infinity : pending);
          setError(error);
          if (error) {
            setEditing(true);
            return;
          }
          const numericQuantity = Number(quantity);
          const approved = await confirm(
            retry
              ? 'Verificar o resultado da mesma operação de compra sem duplicar o lançamento?'
              : `Confirmar compra efetiva de ${quantity} unidade(s) de ${row.description}, por ${currency(total)}? Fornecedor: ${row.supplier_name}. Saldo restante: ${Math.max(0, pending - numericQuantity)}. Esta ação registra a compra, sem registrar recebimento físico.`,
          );
          if (!approved) return;
          const payload = retry ?? {
            target: row.id,
            ...(row.reservation ? { reservation: row.reservation } : {}),
            purchased_quantity: quantity,
            paid_unit_price: paid,
            operation_id: crypto.randomUUID(),
          };
          sessionStorage.setItem(storageKey, JSON.stringify(payload));
          setSending(true);
          const result = await register(payload);
          if (!result || result.uncertain) setRetry(payload);
          else {
            sessionStorage.removeItem(storageKey);
            setRetry(null);
            if (result.saved) {
              setQuantity('');
              setPrice('');
              setQuick(false);
              setEditing(false);
            }
          }
          setError(result?.error);
        } catch {
          setError(
            'Não foi possível manter a chave da operação. Confira o histórico antes de repetir.',
          );
        } finally {
          guard.current = false;
          setSending(false);
        }
      }}
    >
      {!retry && (
        <>
          <label className="flex items-center gap-2 text-sm font-medium">
            <input
              type="checkbox"
              disabled={busy}
              checked={quick}
              onChange={(event) => {
                const checked = event.target.checked;
                setQuick(checked);
                setQuantity(checked ? String(pending) : '');
                setPrice(checked && hasPrice ? reference : '');
                setEditing(checked && !hasPrice);
                setError('');
              }}
            />{' '}
            Usar saldo e referência
          </label>
          <Button
            type="button"
            variant="outline"
            disabled={busy}
            onClick={() => setEditing(!editing)}
          >
            {editing ? 'Recolher campos' : 'Editar quantidade ou valor'}
          </Button>
        </>
      )}
      {quantity && (
        <span className="text-sm">
          {quantity} un. · {price ? currency(String(price)) + ' / un.' : 'Informe o preço unitário'}
        </span>
      )}
      <div hidden={!editing}>
        <label className="grid min-w-0 gap-1">
          Quantidade comprada
          <Input
            disabled={busy || !!retry}
            required
            inputMode="numeric"
            value={quantity}
            onChange={(event) => {
              setQuick(false);
              setQuantity(event.target.value);
            }}
          />
        </label>
        <label className="grid min-w-0 gap-1">
          Valor unitário pago (R$)
          <Input
            disabled={busy || !!retry}
            required
            inputMode="decimal"
            pattern="[0-9]+([,.][0-9]{1,6})?"
            value={price}
            onChange={(event) => {
              setQuick(false);
              setPrice(event.target.value);
            }}
          />
        </label>
      </div>
      {error && <p role="alert">{error}</p>}
      <Button disabled={busy}>
        {sending ? 'Registrando…' : retry ? 'Verificar compra' : 'Registrar compra'}
      </Button>
    </form>
  );
}

function QuoteRequest({ rows }) {
  const [open, setOpen] = useState(false);
  const message = quoteMessage(rows, rows[0]);
  if (!message) return null;
  return (
    <div className="mt-3 flex flex-wrap items-center gap-3">
      <Button type="button" variant="outline" onClick={() => setOpen(true)}>
        Gerar solicitação de orçamento
      </Button>

      {open && (
        <OrderMessages
          groups={[{ id: rows[0].batch_id, title: rows[0].supplier_name, text: message }]}
          onClose={() => setOpen(false)}
        />
      )}
    </div>
  );
}

export default function BuyerLots({ api, company, buyerId, mode = 'inbox' }) {
  const model = useBuyerLots(api, company.company_id);
  const confirm = useConfirm();
  const [search, setSearch] = useSectorFilter(`lots.${mode}.search`, '');
  const [status, setStatus] = useSectorFilter(
    `lots.${mode}.status`,
    mode === 'lots' ? 'open' : 'pending',
  );
  const [historyId, setHistoryId] = useState(null);
  useEffect(() => {
    if (model.busy) setHistoryId(null);
  }, [model.busy]);
  const [drafts, setDrafts] = useState({});
  const [selectedIds, setSelectedIds] = useState([]);
  const [bulkSupplierId, setBulkSupplierId] = useState('');
  useEffect(() => {
    setSelectedIds([]);
    setBulkSupplierId('');
    setDrafts({});
  }, [company.company_id, buyerId]);
  const query = normalizeProductText(search);
  const isPending = mode === 'pending';
  const [receipts, setReceipts] = useState(null);
  useEffect(() => {
    if (!isPending) return;
    let active = true;
    setReceipts(null);
    readPages((page) =>
      api.rpc(
        'receiving_details',
        { target_company: company.company_id },
        { ...page, order: 'batch_sequence,created_at,request_id,supplier_id' },
      ),
    )
      .then((rows) => {
        if (active) setReceipts(rows);
      })
      .catch(() => {
        if (active) setReceipts(false);
      });
    return () => {
      active = false;
    };
  }, [api, company.company_id, isPending, model.requests]);
  const isLots = mode === 'lots' || isPending;
  const active = model.requests.filter((item) => item.status === 'open');
  const pending = active.filter((item) => !item.batch_id);
  const openLots = model.groups.filter((group) => group.batchId && group.status === 'open');
  const includesSearch = (row) =>
    normalizeProductText(
      [
        row.customer_name,
        row.description,
        row.salesperson_name,
        row.supplier_name,
        row.suggested_supplier_name,
      ].join(' '),
    ).includes(query);
  const groups = isLots
    ? isPending
      ? model.groups
          .map((group) => ({
            ...group,
            id: group.batchId,
            title: group.supplier,
            rows: group.rows.filter(
              (r) => !r.reservation && pendingPurchase(r) && includesSearch(r),
            ),
          }))
          .filter((group) => group.rows.length)
          .map((group) => ({ ...group, count: group.rows.length }))
      : model.groups
          .filter((group) => group.batchId && (status === 'all' || group.status === status))
          .map((group) => ({
            ...group,
            id: group.batchId,
            title: group.supplier,
            rows: group.status === 'confirmed' ? group.rows.filter(includesSearch) : group.rows,
            count:
              group.status === 'confirmed'
                ? group.rows.filter(includesSearch).length
                : group.rows.length,
          }))
          .filter((group) => group.rows.some(includesSearch))
    : groupSellerRequests(model.requests)
        .filter((group) =>
          group.rows.some(
            (row) =>
              (status === 'all' || (row.status === 'open' && !row.batch_id)) && includesSearch(row),
          ),
        )
        .map((group) => ({ ...group, title: group.customer, count: group.rows.length }));
  const selectedRows = model.requests.filter((row) => selectedIds.includes(row.id));
  const bulkEligible = (row) =>
    !row.reservation &&
    row.status === 'open' &&
    (!row.batch_id || row.batch_status === 'open') &&
    Number(row.purchased_quantity || 0) === 0 &&
    Number(row.allocated_quantity || 0) === 0;
  const statusOptions = isPending
    ? [['pending', 'Saldos a comprar']]
    : isLots
      ? [
          ['open', 'Lotes abertos'],
          ['confirmed', 'Lotes fechados'],
          ['all', 'Todos os lotes'],
        ]
      : [
          ['pending', 'Aguardando fornecedor'],
          ['all', 'Todas as solicitações'],
        ];

  return (
    <section className="panel grid w-full min-w-0 gap-4">
      <div className="flex flex-wrap gap-4">
        <p>
          <strong>{pending.length}</strong> itens aguardando fornecedor
        </p>
        <p>
          <strong>{openLots.length}</strong> lotes abertos
        </p>
      </div>
      {isPending && (
        <section className="grid gap-2">
          <h2 className="font-semibold">Aguardando recebimento</h2>
          {receipts === null
            ? 'Carregando saldos…'
            : receipts === false
              ? 'Falha ao consultar recebimentos.'
              : receipts.length === 0
                ? 'Nenhuma compra aguardando recebimento.'
                : receipts
                    .filter(
                      (r) =>
                        r.company_id === company.company_id &&
                        includesSearch({ ...r, description: r.product_name }),
                    )
                    .map((r) => (
                      <p
                        className="rounded-lg bg-blue-50 p-3 text-sm"
                        key={r.request_id + r.supplier_id}
                      >
                        {r.product_name} · {r.supplier_name} · {r.customer_name} · {r.request_code}{' '}
                        · Lote {r.batch_sequence} · A receber {r.pending_quantity}
                      </p>
                    ))}
        </section>
      )}
      {isPending && (
        <BuyerReceivingAlerts
          key={company.company_id}
          api={api}
          companyId={company.company_id}
          query={query}
        />
      )}
      {mode !== 'overview' && (
        <>
          <div className="grid min-w-0 gap-3 sm:grid-cols-2">
            <label className="grid min-w-0 gap-1">
              Pesquisar
              <Input
                value={search}
                onChange={(event) => setSearch(event.target.value)}
                placeholder="Cliente, produto, vendedor ou fornecedor"
              />
            </label>
            <label className="grid min-w-0 gap-1">
              Situação
              <SelectField
                value={status}
                onChange={(event) => setStatus(event.target.value)}
                className="w-full"
              >
                {statusOptions.map(([value, label]) => (
                  <option key={value} value={value}>
                    {label}
                  </option>
                ))}
              </SelectField>
            </label>
          </div>
          {mode !== 'overview' && !(mode === 'lots' && status === 'confirmed') && (
            <>
              <div
                className="flex min-w-0 flex-wrap items-end gap-3"
                role="toolbar"
                aria-label="Classificar itens selecionados"
              >
                <label className="grid w-full min-w-0 gap-1 sm:w-64">
                  Fornecedor efetivo
                  <SelectField
                    aria-label="Fornecedor efetivo para itens selecionados"
                    value={bulkSupplierId}
                    onChange={(event) => setBulkSupplierId(event.target.value)}
                    className="w-full min-w-0 max-w-full"
                  >
                    <option value="">Selecione fornecedor</option>
                    {model.suppliers.map((item) => (
                      <option key={item.id} value={item.id}>
                        {item.trade_name || item.legal_name}
                      </option>
                    ))}
                  </SelectField>
                </label>
                <Button
                  type="button"
                  disabled={model.busy || !selectedRows.length || !bulkSupplierId}
                  onClick={async () => {
                    const succeeded = await model.classifyMany(
                      selectedRows.map((row) => row.id),
                      bulkSupplierId,
                    );
                    if (succeeded) setSelectedIds([]);
                  }}
                >
                  Classificar selecionados
                </Button>
                <Button
                  type="button"
                  variant="outline"
                  disabled={!selectedIds.length}
                  onClick={() => setSelectedIds([])}
                >
                  Limpar seleção
                </Button>
              </div>
              <small className="muted">
                Somente IDs marcados entram nesta ação. Filtros e grupos não incluem outros itens
                automaticamente.
              </small>
              <strong>{selectedRows.length} selecionado(s)</strong>
            </>
          )}
          {model.feedback && <p role="status">{model.feedback}</p>}
          {model.stale && (
            <p role="alert">Falha ao atualizar os saldos. Reabra a tela antes de outra operação.</p>
          )}
          {model.loading && <p role="status">Carregando solicitações…</p>}
          {!model.loading && !model.error && !groups.length && (
            <p className="muted">Nenhum resultado para estes filtros.</p>
          )}
          {groups.map((group) => (
            <details
              className="min-w-0 rounded-lg border border-[#dce5f2] p-3 [overflow-wrap:anywhere]"
              key={group.id}
              open={isPending || undefined}
            >
              <summary className="cursor-pointer font-semibold">
                {isLots
                  ? `Lote ${group.rows[0]?.batch_sequence ?? group.batchId.slice(0, 8)} · ${group.status === 'open' ? 'Aberto' : 'Fechado'} · `
                  : ''}
                {isLots ? (
                  <span className="mr-1 rounded-md bg-blue-50 px-2 py-1 text-blue-900">
                    {group.title || 'Fornecedor não informado'}
                  </span>
                ) : (
                  group.title
                )}{' '}
                · {group.count} {group.count === 1 ? 'item' : 'itens'}
              </summary>
              {mode === 'lots' && group.status === 'confirmed' && (
                <QuoteRequest rows={group.rows} />
              )}
              {isLots && group.status === 'open' && (
                <Button
                  type="button"
                  variant="outline"
                  className="mt-3"
                  disabled={model.busy}
                  onClick={async () => {
                    if (
                      await confirm(
                        'Fechar este lote? Após fechar, os itens e fornecedores ficam bloqueados.',
                      )
                    )
                      await model.close(group.batchId);
                  }}
                >
                  Fechar lote
                </Button>
              )}
              {mode === 'lots' && group.status === 'confirmed' ? (
                <ClosedLot
                  key={JSON.stringify([buyerId, company.company_id, group.id])}
                  drafts={drafts}
                  setDrafts={setDrafts}
                  rows={group.rows}
                  model={model}
                  api={api}
                  company={company.company_id}
                  buyerId={buyerId}
                  Legacy={PurchaseEntryForm}
                  stored={storedPurchase}
                />
              ) : (
                <ul className="mt-3 grid list-none gap-3 p-0">
                  {group.rows.map((row) => {
                    const purchased = Number(row.purchased_quantity || 0);
                    const storageKey = JSON.stringify([
                      'purchase',
                      buyerId,
                      company.company_id,
                      row.id,
                      ...(row.reservation ? [row.reservation] : []),
                    ]);
                    const remaining = availableBalance(row);
                    return (
                      <li
                        key={row.reservation || row.id}
                        className="grid min-w-0 gap-2 rounded-lg bg-[#f4f7fb] p-3"
                      >
                        {bulkEligible(row) && (
                          <label className="flex items-center gap-2">
                            <input
                              type="checkbox"
                              checked={selectedIds.includes(row.id)}
                              aria-label={`Selecionar ${row.description} para classificação em massa`}
                              onChange={(event) =>
                                setSelectedIds((current) =>
                                  event.target.checked
                                    ? [...new Set([...current, row.id])]
                                    : current.filter((id) => id !== row.id),
                                )
                              }
                            />
                            Selecionar para classificação
                          </label>
                        )}
                        <div>
                          <strong>{row.description}</strong> ·{' '}
                          {row.original_quantity ?? row.quantity} un.
                          {row.cancelled_quantity > 0 && (
                            <p>Reserva cancelada · {row.cancelled_quantity} liberadas</p>
                          )}
                          {row.quoted_unit_price != null && (
                            <>
                              {' '}
                              · Informado por Vendas {formatSellerMoney(row.quoted_unit_price)} /
                              un.
                            </>
                          )}
                        </div>
                        <p className="muted">
                          {row.customer_name} ·{' '}
                          {row.salesperson_name || 'Vendedor não identificado'} ·{' '}
                          {new Date(row.created_at).toLocaleString('pt-BR')}
                        </p>
                        <p>
                          {row.request_code}{' '}
                          {row.reservation && ' · Reservado do lote ' + row.origin}
                        </p>
                        {row.unavailable && <p>Sem disponibilidade · {row.unavailable}</p>}
                        {isPending && (
                          <p>
                            {Number(row.purchased_quantity) > 0
                              ? 'Compra parcial'
                              : 'Aguardando compra'}{' '}
                            · Saldo total a comprar{' '}
                            {Number(row.quantity) - Number(row.purchased_quantity || 0)} · Lote de
                            origem {row.batch_sequence}
                          </p>
                        )}
                        {row.reservations?.map((v) => (
                          <Reservation
                            key={v.id}
                            reservation={v}
                            row={row}
                            model={model}
                            allowCancel={isPending}
                          />
                        ))}
                        {productRecognitionLabel(row.description) && (
                          <p className="muted">{productRecognitionLabel(row.description)}</p>
                        )}
                        <p>
                          {row.status === 'cancelled'
                            ? 'Cancelado'
                            : !row.batch_id
                              ? 'Aguardando fornecedor'
                              : row.batch_status === 'confirmed'
                                ? 'Lote fechado'
                                : 'Lote aberto'}
                          {row.suggested_supplier_name && (
                            <> · Sugestão: {row.suggested_supplier_name}</>
                          )}
                          {row.supplier_name && <> · Efetivo: {row.supplier_name}</>}
                        </p>
                        {!row.reservation &&
                          row.status === 'open' &&
                          (!row.batch_id || row.batch_status === 'open') && (
                            <div className="grid min-w-0 grid-cols-1 items-center gap-2 sm:grid-cols-[minmax(0,16rem)_auto]">
                              <SelectField
                                aria-label="Fornecedor efetivo"
                                className="w-full min-w-0 max-w-full"
                                value={model.classification(row)}
                                onChange={(event) =>
                                  model.setClassifications((current) => ({
                                    ...current,
                                    [row.id]: event.target.value,
                                  }))
                                }
                              >
                                <option value="">Selecione fornecedor</option>
                                {model.suppliers.map((item) => (
                                  <option key={item.id} value={item.id}>
                                    {item.trade_name || item.legal_name}
                                  </option>
                                ))}
                              </SelectField>
                              <Button
                                type="button"
                                disabled={
                                  model.busy ||
                                  !model.classification(row) ||
                                  model.classification(row) === row.supplier_id
                                }
                                className="w-full sm:w-auto sm:justify-self-start"
                                onClick={() => model.classify(row)}
                              >
                                {row.batch_id ? 'Alterar fornecedor' : 'Confirmar fornecedor'}
                              </Button>
                            </div>
                          )}
                        {row.status === 'open' && row.batch_status === 'confirmed' && (
                          <>
                            <div className="flex flex-wrap items-center gap-3 text-sm">
                              <span>Compradas: {purchased}</span>
                              <strong className="rounded-md bg-white px-3 py-2 text-blue-900">
                                Saldo a comprar: {remaining}
                              </strong>
                            </div>
                            {isLots && (
                              <PurchaseFollowup row={row} model={model} allowReserve={isPending} />
                            )}
                            {isLots && (remaining > 0 || storedPurchase(storageKey)) && (
                              <PurchaseEntryForm
                                row={row}
                                pending={remaining}
                                busy={model.busy || model.stale}
                                storageKey={storageKey}
                                register={model.registerPurchase}
                              />
                            )}
                          </>
                        )}
                        {row.id && (
                          <div className="min-w-0">
                            <Button
                              type="button"
                              variant="outline"
                              disabled={model.busy}
                              aria-expanded={historyId === row.id}
                              aria-label={'Histórico de compras de ' + row.description}
                              onClick={() => setHistoryId(historyId === row.id ? null : row.id)}
                            >
                              {historyId === row.id ? 'Ocultar histórico' : 'Histórico de compras'}
                            </Button>
                            {historyId === row.id && !model.busy && (
                              <CompanyHistory
                                key={JSON.stringify([company.company_id, row.id])}
                                api={api}
                                company={company.company_id}
                                request={row.id}
                              />
                            )}
                          </div>
                        )}
                      </li>
                    );
                  })}
                </ul>
              )}
            </details>
          ))}
        </>
      )}
      {model.error && (
        <p role="alert" className="text-red-800">
          {repairMojibake(model.error)}
        </p>
      )}
    </section>
  );
}
