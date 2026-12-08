import React from 'react';
import { Input } from '@/components/ui/input.jsx';
import { SelectField } from '@/components/ui/select-field.jsx';

export default function PurchaseReportFilters({
  dates,
  changeDate,
  client,
  setClient,
  seller,
  setSeller,
  names,
}) {
  const labelClassName = 'flex min-w-0 flex-col gap-1.5 text-xs font-semibold text-[#53647c]';
  return (
    <div className="mb-5 mt-5 grid grid-cols-1 gap-[13px] min-[360px]:grid-cols-2 sm:grid-cols-4">
      <label className={labelClassName}>
        Compras de
        <Input
          aria-label="Data inicial da compra"
          type="date"
          value={dates.from}
          onChange={(event) => changeDate('from', event.target.value)}
        />
      </label>
      <label className={labelClassName}>
        Compras até
        <Input
          aria-label="Data final da compra"
          type="date"
          value={dates.to}
          onChange={(event) => changeDate('to', event.target.value)}
        />
      </label>
      <label className={labelClassName}>
        Cliente
        <SelectField
          aria-label="Cliente do relatório"
          className="w-full"
          value={client}
          onChange={(event) => setClient(event.target.value)}
        >
          <option value="">Todos os clientes</option>
          {names('client').map((name) => (
            <option key={name}>{name}</option>
          ))}
        </SelectField>
      </label>
      <label className={labelClassName}>
        Vendedor
        <SelectField
          aria-label="Vendedor do relatório"
          className="w-full"
          value={seller}
          onChange={(event) => setSeller(event.target.value)}
        >
          <option value="">Todos os vendedores</option>
          {names('seller').map((name) => (
            <option key={name}>{name}</option>
          ))}
        </SelectField>
      </label>
    </div>
  );
}
