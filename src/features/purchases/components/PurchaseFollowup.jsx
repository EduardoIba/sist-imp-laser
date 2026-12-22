import React, { useState } from 'react';
import { Button } from '@/components/ui/button.jsx';
import { Input } from '@/components/ui/input.jsx';
import { SelectField } from '@/components/ui/select-field.jsx';
import { useConfirm } from '@/components/ui/confirm-provider.jsx';
import { validatePurchase } from '../domain/companyPurchase.js';

export function availableBalance(row) {
  const reserved = (row.reservations ?? []).reduce(
    (sum, v) => sum + Number(v.quantity) - Number(v.purchased_quantity),
    0,
  );
  return Math.max(
    0,
    Math.round((Number(row.quantity) - Number(row.purchased_quantity || 0) - reserved) * 10000) /
      10000,
  );
}
export function pendingPurchase(row) {
  return (
    row.status === 'open' &&
    row.batch_status === 'confirmed' &&
    Number(row.quantity) > Number(row.purchased_quantity || 0) &&
    (row.unavailable || Number(row.purchased_quantity) > 0 || row.reservations?.length)
  );
}

export function PurchaseFollowup({ row, model, allowReserve }) {
  const [reason, setReason] = useState('');
  const [vendor, setVendor] = useState('');
  const [amount, setAmount] = useState('');
  const [price, setPrice] = useState(String(row.quoted_unit_price ?? ''));
  const [error, setError] = useState('');
  const confirm = useConfirm();
  const balance = availableBalance(row);
  if (!balance || row.reservation) return null;
  async function reserve() {
    const result = validatePurchase(amount, price, balance);
    setError(result.error);
    if (result.error || !vendor) return;
    if (
      await confirm(
        'Reservar ' +
          amount +
          ' unidade(s) em lote aberto? Feche o lote de destino para registrar a compra.',
      )
    ) {
      if (
        await model.followup({
          target: row.id,
          reason_text: null,
          vendor,
          amount,
          reference_price: result.price,
        })
      ) {
        setAmount('');
        setVendor('');
      }
    }
  }
  return allowReserve ? (
    <details>
      <summary className="cursor-pointer font-semibold text-blue-800">
        Reservar saldo em outro fornecedor
      </summary>
      <div className="grid gap-2 mt-2 sm:grid-cols-2">
        <label>
          Fornecedor
          <SelectField value={vendor} onChange={(e) => setVendor(e.target.value)}>
            <option value="">Selecione</option>
            {model.suppliers
              .filter((s) => s.id !== row.supplier_id)
              .map((s) => (
                <option key={s.id} value={s.id}>
                  {s.trade_name || s.legal_name}
                </option>
              ))}
          </SelectField>
        </label>
        <label>
          Quantidade a reservar
          <Input inputMode="numeric" value={amount} onChange={(e) => setAmount(e.target.value)} />
        </label>
        <label>
          Preço unitário previsto
          <Input inputMode="decimal" value={price} onChange={(e) => setPrice(e.target.value)} />
        </label>
        <Button disabled={model.busy || !vendor} onClick={reserve}>
          Reservar no lote aberto
        </Button>
        {error && <p role="alert">{error}</p>}
      </div>
    </details>
  ) : (
    <details>
      <summary className="cursor-pointer font-semibold text-blue-800">Sem disponibilidade</summary>
      <label>
        Motivo da indisponibilidade
        <Input value={reason} onChange={(e) => setReason(e.target.value)} />
      </label>
      <Button
        disabled={!reason.trim() || model.busy}
        onClick={async () => {
          if (await model.followup({ target: row.id, reason_text: reason.trim() })) setReason('');
        }}
      >
        Registrar pendência
      </Button>
    </details>
  );
}
