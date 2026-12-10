import { Button } from '@/components/ui/button.jsx';
import { Input } from '@/components/ui/input.jsx';
import { SelectField } from '@/components/ui/select-field.jsx';
import { useConfirm } from '@/components/ui/confirm-provider.jsx';
import { normalizeProductText, productRecognitionLabel } from '@/shared/domain/productIdentity.js';
import React, { useState } from 'react';
import { useBuyerLots } from '../hooks/use-buyer-lots.js';
import { formatSellerMoney, groupSellerRequests } from '../domain/sellerSubmissions.js';

function PurchaseEntryForm({ row, pending, busy, register }) {
  const [quantity, setQuantity] = useState('');
  const [price, setPrice] = useState('');
  const [operationId, setOperationId] = useState(() => crypto.randomUUID());
  return (
    <form
      className="flex flex-wrap items-end gap-2"
      onSubmit={async (event) => {
        event.preventDefault();
        if (await register(row, Number(quantity), Number(price.replace(',', '.')), operationId)) {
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
    <section className="panel grid gap-4">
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
            <label className="grid gap-1">
              Pesquisar
              <Input
                value={search}
                onChange={(event) => setSearch(event.target.value)}
                placeholder="Cliente, produto, vendedor ou fornecedor"
              />
            </label>
            <label className="grid gap-1">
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
                        <div className="flex min-w-0 flex-wrap items-center gap-2">
                          <SelectField
                            aria-label="Fornecedor efetivo"
                            className="min-w-0 max-w-full"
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
          {model.error}
        </p>
      )}
    </section>
  );
}
