import QuoteRequest from './QuoteRequest.jsx';
import React, { useState, useRef } from 'react';
import { Button } from '@/components/ui/button.jsx';
import { Input } from '@/components/ui/input.jsx';
import { SelectField } from '@/components/ui/select-field.jsx';
import { useConfirm } from '@/components/ui/confirm-provider.jsx';
import { availableBalance } from '../domain/quoteMessage.js';
import { validatePurchase } from '../domain/companyPurchase.js';
import { scaledDecimal, formatScaled } from '../domain/budgetDecimals.js';
import { formatSellerMoney } from '../domain/sellerSubmissions.js';
import { productRecognitionLabel } from '@/shared/domain/productIdentity.js';
import { Reservation, PurchaseFollowup } from './PurchaseFollowup.jsx';
import CompanyHistory from './CompanyHistory.jsx';

function summary(lines) {
  const cents = lines.reduce((sum, l) => sum + scaledDecimal(l.total, 2), 0n);
  return (
    lines.length +
    ' produto(s) · ' +
    lines.reduce((sum, l) => sum + Number(l.data.quantity), 0) +
    ' un. · R$ ' +
    formatScaled(cents, 2, false).replace('.', ',')
  );
}
export default function ClosedLot({
  rows,
  model,
  api,
  company,
  companyName,
  buyerId,
  Legacy,
  stored,
  drafts,
  setDrafts,
}) {
  const batch = rows[0].batch_id;
  const storage = JSON.stringify(['lot', buyerId, company, batch]);
  const [retry, setRetry] = useState(() => stored(storage));
  const [history, setHistory] = useState(null);
  const [message, setMessage] = useState('');
  const confirm = useConfirm();
  const guard = useRef(false);
  const busy = model.busy || model.stale;
  const lines = rows.map((row) => {
    const balance = availableBalance(row);
    const key = row.reservation || row.id;
    const legacyKey = JSON.stringify([
      'purchase',
      buyerId,
      company,
      row.id,
      ...(row.reservation ? [row.reservation] : []),
    ]);
    const legacy = stored(legacyKey);
    const draft = drafts[key]?.balance === balance ? drafts[key] : {};
    const {
      quantity = String(balance),
      price = String(row.reservation_price ?? row.quoted_unit_price ?? ''),
      supplier = row.supplier_id,
      editing = false,
      selected = false,
    } = draft;
    const checked = validatePurchase(quantity, price, balance);
    const vendor = model.suppliers.find((s) => s.id === supplier);
    const unavailable = row.unavailable && !row.reservation;
    const error =
      checked.error ||
      (!vendor
        ? 'Escolha um fornecedor ativo.'
        : unavailable && !editing
          ? 'Revise a indisponibilidade em Editar compra.'
          : '');
    const active = balance > 0 && row.status === 'open' && !legacy;
    const eligible = active && !error && !unavailable;
    const data = {
      request_id: row.id,
      reservation_id: row.reservation ?? null,
      supplier_id: supplier,
      expected_balance: balance,
      quantity,
      price: checked.price,
      reviewed: editing,
    };
    return {
      row,
      key,
      balance,
      legacyKey,
      legacy,
      draft,
      quantity,
      price,
      supplier,
      editing,
      selected,
      active,
      error,
      eligible,
      data,
      total: checked.total,
    };
  });
  const valid = lines.filter((l) => l.eligible);
  const selection = valid.filter((l) => l.selected);
  function update(line, patch) {
    setMessage('');
    setDrafts((prev) => ({
      ...prev,
      [line.key]: { ...line.draft, balance: line.balance, ...patch },
    }));
  }
  async function submit(list, bulk) {
    if (guard.current || busy) return;
    guard.current = true;
    try {
      setMessage('');
      if (!retry && bulk && !(await confirm('Registrar ' + summary(list) + ' neste lote?'))) return;
      const payload = retry ?? {
        target_company: company,
        source_batch: batch,
        operation_id: crypto.randomUUID(),
        bulk,
        lines: list.map((l) => l.data),
      };
      try {
        sessionStorage.setItem(storage, JSON.stringify(payload));
      } catch {
        setMessage('Ative o armazenamento da sessão para registrar com segurança.');
        return;
      }
      setRetry(payload);
      const result = await model.registerPurchase(payload);
      if (!result || result.uncertain) {
        setMessage(result?.error || 'Confira a operação pendente.');
        return;
      }
      sessionStorage.removeItem(storage);
      setRetry(null);
      if (result.saved) {
        setDrafts((prev) =>
          Object.fromEntries(
            Object.entries(prev).filter(
              ([key]) => !payload.lines.some((l) => (l.reservation_id || l.request_id) === key),
            ),
          ),
        );
        setHistory(null);
      } else {
        const failed = payload.lines[Number(result.error.match(/Linha (\d+)/)?.[1]) - 1];
        const product = rows.find((r) => r.id === failed?.request_id)?.description;
        setMessage((product ? product + ' · ' : '') + result.error);
      }
    } finally {
      guard.current = false;
    }
  }
  return (
    <div className="mt-3 min-w-0 text-sm">
      <QuoteRequest
        rows={(selection.length ? selection : lines.filter((l) => l.active)).map((l) => l.row)}
        selected={selection.length}
        scope={{ ...rows[0], company_id: company, company_name: companyName }}
        disabled={busy || !!retry || !model.suppliers.some((s) => s.id === rows[0].supplier_id)}
      />
      {retry && (
        <Button disabled={busy} onClick={() => submit([], false)}>
          Verificar operação pendente
        </Button>
      )}
      {message && (
        <p role="alert" className="my-2 font-semibold text-red-800">
          {message}
        </p>
      )}
      <fieldset disabled={busy || !!retry} className="min-w-0" aria-label="Compras do lote">
        <div className="flex flex-wrap items-center gap-3 rounded-lg bg-blue-50 p-3 text-blue-950">
          <label className="flex items-center gap-2 font-semibold">
            <input
              type="checkbox"
              disabled={!valid.length}
              checked={!!valid.length && selection.length === valid.length}
              onChange={(e) =>
                lines.forEach((l) => update(l, { selected: e.target.checked && l.eligible }))
              }
            />
            Selecionar todos
          </label>
          <strong aria-live="polite" className="mr-auto">
            {summary(selection)}
          </strong>
          <Button disabled={!selection.length} onClick={() => submit(selection, true)}>
            Registrar selecionados
          </Button>
          <Button variant="outline" disabled={!valid.length} onClick={() => submit(valid, true)}>
            Registrar todas as compras
          </Button>
          <small className="w-full">Somente itens elegíveis visíveis · {summary(valid)}</small>
        </div>
        <ul className="divide-y">
          {lines.map((line) => {
            const {
              row,
              key,
              balance,
              quantity,
              price,
              supplier,
              editing,
              active,
              eligible,
              error,
              total,
              legacy,
              legacyKey,
            } = line;
            const change = (patch) => update(line, patch);
            return (
              <li key={key} className="min-w-0 py-3">
                <div className="flex flex-wrap items-start gap-x-4 gap-y-2">
                  <input
                    type="checkbox"
                    className="mt-1"
                    aria-label={'Selecionar ' + row.description}
                    disabled={!eligible}
                    checked={eligible && line.selected}
                    onChange={(e) => change({ selected: e.target.checked })}
                  />
                  <div className="min-w-0 flex-1 basis-52">
                    <strong className="text-base">{row.description}</strong>
                    <p>
                      {[row.request_code, row.customer_name, row.salesperson_name]
                        .filter(Boolean)
                        .join(' · ')}
                    </p>
                    <p className="text-slate-600">
                      {row.original_quantity ?? row.quantity} un. · Vendas{' '}
                      {row.quoted_unit_price ? formatSellerMoney(row.quoted_unit_price) : 'A cotar'}{' '}
                      · {row.supplier_name}
                    </p>
                    {row.reservation && <p>Reservado do lote {row.origin}</p>}
                    {row.cancelled_quantity > 0 && (
                      <p>Reserva cancelada · {row.cancelled_quantity} liberadas</p>
                    )}
                    {row.unavailable && !row.reservation && (
                      <p className="text-amber-800">Sem disponibilidade · {row.unavailable}</p>
                    )}
                    {productRecognitionLabel(row.description)}
                  </div>
                  <div>
                    <strong className="text-blue-900">
                      {row.status === 'cancelled' ? 'Cancelado' : 'Saldo a comprar: ' + balance}
                    </strong>
                    <p>Compradas: {Number(row.purchased_quantity || 0)}</p>
                  </div>
                  {active && (
                    <div className="min-w-0">
                      <strong>
                        {quantity} un. × {price ? 'R$ ' + price.replace('.', ',') : 'A cotar'}
                      </strong>
                      {total && !error && <p>Total R$ {total.replace('.', ',')}</p>}
                    </div>
                  )}
                  <div className="flex flex-wrap gap-2">
                    {active && (
                      <>
                        <Button
                          variant="outline"
                          aria-expanded={editing}
                          onClick={() =>
                            editing
                              ? setDrafts((prev) => ({ ...prev, [key]: undefined }))
                              : change({ editing: true })
                          }
                        >
                          {editing ? 'Desfazer edição' : 'Editar compra'}
                        </Button>
                        <Button disabled={!!error} onClick={() => submit([line], false)}>
                          Registrar compra
                        </Button>
                      </>
                    )}
                    <Button
                      variant="outline"
                      aria-expanded={history === key}
                      aria-label={'Histórico de compras de ' + row.description}
                      onClick={() => setHistory(history === key ? null : key)}
                    >
                      Histórico
                    </Button>
                  </div>
                </div>
                {legacy && (
                  <Legacy
                    row={row}
                    pending={balance}
                    busy={busy}
                    storageKey={legacyKey}
                    register={model.registerPurchase}
                  />
                )}
                {active && (editing || !price) && (
                  <div className="my-2 grid min-w-0 gap-3 rounded-lg bg-slate-50 p-2 sm:grid-cols-3">
                    <label>
                      Quantidade comprada
                      <Input
                        inputMode="numeric"
                        value={quantity}
                        onChange={(e) => change({ quantity: e.target.value })}
                      />
                    </label>
                    <label>
                      Valor unitário pago (R$)
                      <Input
                        inputMode="decimal"
                        value={price}
                        onChange={(e) => change({ price: e.target.value })}
                      />
                    </label>
                    <label className="min-w-0">
                      Fornecedor efetivo
                      <SelectField
                        disabled={!!row.reservation}
                        value={supplier}
                        onChange={(e) => change({ supplier: e.target.value })}
                      >
                        {model.suppliers.map((s) => (
                          <option key={s.id} value={s.id}>
                            {s.trade_name || s.legal_name}
                          </option>
                        ))}
                      </SelectField>
                    </label>
                  </div>
                )}
                {active && error && <p className="text-amber-900">{error}</p>}
                {row.reservations?.map((v) => (
                  <Reservation key={v.id} reservation={v} row={row} model={model} />
                ))}
                {active && <PurchaseFollowup row={row} model={model} allowReserve={false} />}
                {history === key && !busy && (
                  <CompanyHistory api={api} company={company} request={row.id} />
                )}
              </li>
            );
          })}
        </ul>
      </fieldset>
    </div>
  );
}
