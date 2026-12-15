import { Button } from '@/components/ui/button.jsx';
import { Input } from '@/components/ui/input.jsx';
import { SelectField } from '@/components/ui/select-field.jsx';
import { useConfirm } from '@/components/ui/confirm-provider.jsx';
import { normalizeProductText, productRecognitionLabel } from '@/shared/domain/productIdentity.js';
import React, { useEffect, useState } from 'react';
import { useBuyerLots } from '../hooks/use-buyer-lots.js';
import { formatSellerMoney, groupSellerRequests } from '../domain/sellerSubmissions.js';
import { calculateBudgetLine } from '../domain/budgetDecimals.js';
import { repairMojibake } from '@/shared/text/repairMojibake.js';

const currency = (amount) =>
  Number(amount || 0).toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' });

function PurchaseEntryForm({ row, pending, busy, register }) {
  const [quantity, setQuantity] = useState('');
  const [price, setPrice] = useState('');
  const [operationId, setOperationId] = useState(() => crypto.randomUUID());
  const confirm = useConfirm();
  const numericQuantity = Number(quantity);
  const numericPrice = Number(price.replace(',', '.'));
  const total =
    numericQuantity > 0 && numericPrice >= 0
      ? calculateBudgetLine(quantity, price.replace(',', '.'))
      : null;
  return (
    <form
      className="flex flex-wrap items-end gap-2"
      onSubmit={async (event) => {
        event.preventDefault();
        if (
          !(numericQuantity > 0) ||
          numericQuantity > pending ||
          !Number.isFinite(numericPrice) ||
          total == null
        )
          return;
        const approved = await confirm(
          `Confirmar compra efetiva de ${quantity} unidade(s) de ${row.description}, por ${currency(total)}? Fornecedor: ${row.supplier_name}. Saldo restante: ${Math.max(0, pending - numericQuantity)}. Esta ação registra a compra, sem registrar recebimento físico.`,
        );
        if (approved && (await register(row, quantity, price.replace(',', '.'), operationId))) {
          setQuantity('');
          setPrice('');
          setOperationId(crypto.randomUUID());
        }
      }}
    >
      <label className="grid min-w-0 gap-1">
        Quantidade comprada
        <Input
          required
          type="number"
          min="0.0001"
          max={pending}
          step="0.0001"
          value={quantity}
          onChange={(event) => setQuantity(event.target.value)}
        />
      </label>
      <label className="grid min-w-0 gap-1">
        Valor unitário pago (R$)
        <Input
          required
          inputMode="decimal"
          pattern="[0-9]+([,.][0-9]{1,6})?"
          value={price}
          onChange={(event) => setPrice(event.target.value)}
        />
      </label>
      <Button disabled={busy}>Registrar compra</Button>
    </form>
  );
}

export default function BuyerLots({ api, company, mode = 'inbox' }) {
  const model = useBuyerLots(api, company.company_id);
  const confirm = useConfirm();
  const [search, setSearch] = useState('');
  const [status, setStatus] = useState(mode === 'lots' ? 'open' : 'pending');
  const [selectedIds, setSelectedIds] = useState([]);
  const [bulkSupplierId, setBulkSupplierId] = useState('');
  useEffect(() => {
    setSelectedIds([]);
    setBulkSupplierId('');
  }, [company.company_id]);
  const query = normalizeProductText(search);
  const isLots = mode === 'lots';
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
    ? model.groups
        .filter((group) => group.batchId && (status === 'all' || group.status === status))
        .map((group) => ({
          ...group,
          id: group.batchId,
          title: group.supplier,
          count: group.rows.length,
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
    row.status === 'open' &&
    (!row.batch_id || row.batch_status === 'open') &&
    Number(row.purchased_quantity || 0) === 0 &&
    Number(row.allocated_quantity || 0) === 0;
  const statusOptions = isLots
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
          {mode !== 'overview' && (
            <>
              <div
                className="flex min-w-0 flex-wrap items-end gap-3"
                role="toolbar"
                aria-label="Classificar itens selecionados"
              >
                <strong>{selectedRows.length} selecionado(s)</strong>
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
              {model.feedback && <p role="status">{model.feedback}</p>}
            </>
          )}
          {model.loading && <p role="status">Carregando solicitações…</p>}
          {!model.loading && !model.error && !groups.length && (
            <p className="muted">Nenhum resultado para estes filtros.</p>
          )}
          {groups.map((group) => (
            <details
              className="min-w-0 rounded-lg border border-[#dce5f2] p-3 [overflow-wrap:anywhere]"
              key={group.id}
            >
              <summary className="cursor-pointer font-semibold">
                {isLots
                  ? `Lote ${group.rows[0]?.batch_sequence ?? group.batchId.slice(0, 8)} · ${group.status === 'open' ? 'Aberto' : 'Fechado'} · `
                  : ''}
                {group.title} · {group.count} {group.count === 1 ? 'item' : 'itens'}
              </summary>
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
              <ul className="mt-3 grid list-none gap-3 p-0">
                {group.rows.map((row) => {
                  const purchased = Number(row.purchased_quantity || 0);
                  const remaining = Math.max(
                    0,
                    Math.round((Number(row.quantity) - purchased) * 10000) / 10000,
                  );
                  return (
                    <li key={row.id} className="grid min-w-0 gap-2 rounded-lg bg-[#f4f7fb] p-3">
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
                        <strong>{row.description}</strong> · {row.quantity} un.
                        {row.quoted_unit_price != null && (
                          <>
                            {' '}
                            · Informado por Vendas {formatSellerMoney(row.quoted_unit_price)} / un.
                          </>
                        )}
                      </div>
                      <p className="muted">
                        {row.customer_name} · {row.salesperson_name || 'Vendedor não identificado'}{' '}
                        · {new Date(row.created_at).toLocaleString('pt-BR')}
                      </p>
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
                      {row.status === 'open' && (!row.batch_id || row.batch_status === 'open') && (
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
                          <p>
                            Compradas: {purchased} · A comprar: {remaining}
                          </p>
                          {isLots && remaining > 0 && (
                            <PurchaseEntryForm
                              row={row}
                              pending={remaining}
                              busy={model.busy}
                              register={model.registerPurchase}
                            />
                          )}
                        </>
                      )}
                    </li>
                  );
                })}
              </ul>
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
