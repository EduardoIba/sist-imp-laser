import { Button } from '@/components/ui/button.jsx';
import { Input } from '@/components/ui/input.jsx';
import { SelectField } from '@/components/ui/select-field.jsx';
import { Trash2 } from 'lucide-react';
import React, { useState } from 'react';
import { formatSellerMoney } from '../domain/sellerSubmissions.js';
import { normalizeProductText, productRecognitionLabel } from '@/shared/domain/productIdentity.js';

const field = 'grid min-w-0 gap-1.5 text-sm font-medium text-[#435b7c]';
const control = 'h-11 w-full min-w-0 rounded-lg border-[#d6deeb] bg-white';

export default function SellerItemFields({
  item,
  index,
  suppliers,
  onChange,
  onRemove,
  legacy,
  selected,
  onSelect,
  descriptionRef,
}) {
  const [query, setQuery] = useState('');
  const label = (supplier) => supplier.trade_name || supplier.legal_name;
  const filtered = suppliers.filter((supplier) =>
    [supplier.trade_name, supplier.legal_name].some(
      (name) => name && normalizeProductText(name).includes(normalizeProductText(query)),
    ),
  );
  const currentSupplier = suppliers.find((supplier) => supplier.id === item.suggestedSupplierId);
  const options =
    currentSupplier && !filtered.includes(currentSupplier)
      ? [currentSupplier, ...filtered]
      : filtered;
  const price = Number(String(item.unitPrice).replace(',', '.'));
  const recognition = productRecognitionLabel(item.description);
  return (
    <fieldset className="min-w-0 space-y-3 rounded-lg border border-[#dce5f2] p-3">
      <legend className="px-2 font-semibold">Produto {index + 1}</legend>
      {onSelect && (
        <label className="inline-flex items-center gap-2 text-sm text-[#435b7c]">
          <input type="checkbox" checked={selected} onChange={onSelect} />
          Selecionar produto {index + 1}
        </label>
      )}
      <div className="grid min-w-0 gap-3 sm:grid-cols-2 lg:grid-cols-[minmax(0,1fr)_minmax(8rem,0.28fr)_minmax(8rem,0.35fr)]">
        <label className={field} ref={descriptionRef}>
          Produto / descrição
          <Input
            className={control}
            required
            value={item.description}
            onChange={(e) => onChange({ description: e.target.value })}
          />
        </label>
        <label className={field}>
          Quantidade
          <Input
            className={control}
            required
            type="number"
            min="0.0001"
            step="0.0001"
            value={item.quantity}
            onChange={(e) => onChange({ quantity: e.target.value })}
          />
        </label>
        {!legacy && (
          <label className={field}>
            Valor unitário (R$)
            <Input
              className={control}
              required
              inputMode="decimal"
              pattern="[0-9]+([,.][0-9]{1,2})?"
              value={item.unitPrice}
              onChange={(e) => onChange({ unitPrice: e.target.value })}
            />
          </label>
        )}
      </div>
      {recognition && (
        <p className="text-xs text-[#586e8d]">{recognition} · confira a descrição.</p>
      )}
      {!legacy && (
        <div className="grid gap-3 sm:grid-cols-2">
          <label className={field}>
            Pesquisar fornecedor
            <Input
              className={control}
              disabled={!suppliers.length}
              value={query}
              onChange={(e) => setQuery(e.target.value)}
            />
          </label>
          <div className={field}>
            <label htmlFor={`seller-supplier-${item.key}`}>Fornecedor sugerido</label>
            <SelectField
              id={`seller-supplier-${item.key}`}
              className={control}
              value={item.suggestedSupplierId || 'unassigned'}
              onChange={(e) =>
                onChange({
                  suggestedSupplierId: e.target.value === 'unassigned' ? '' : e.target.value,
                })
              }
            >
              <option value="unassigned">Sem fornecedor definido</option>
              {item.suggestedSupplierId && !currentSupplier && (
                <option value={item.suggestedSupplierId}>
                  {item.supplierName || 'Fornecedor indisponível'}
                </option>
              )}
              {options.map((supplier) => (
                <option key={supplier.id} value={supplier.id}>
                  {label(supplier)}
                </option>
              ))}
            </SelectField>
            {!suppliers.length && <small>Nenhum fornecedor ativo cadastrado.</small>}
            {!!suppliers.length && !filtered.length && (
              <small>Nenhum fornecedor encontrado para a pesquisa.</small>
            )}
          </div>
        </div>
      )}
      <div className="flex flex-wrap items-center justify-between gap-2">
        {!legacy && (
          <p className="font-medium">
            Total do item{' '}
            <strong>
              {formatSellerMoney(Number(item.quantity || 0) * (Number.isFinite(price) ? price : 0))}
            </strong>
          </p>
        )}
        {onRemove && (
          <Button type="button" variant="outline" size="sm" onClick={onRemove}>
            <Trash2 aria-hidden="true" /> Remover produto
          </Button>
        )}
      </div>
    </fieldset>
  );
}
