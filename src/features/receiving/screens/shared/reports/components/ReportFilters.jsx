import React from 'react';
import { Input } from '@/components/ui/input.jsx';
import { SelectField } from '@/components/ui/select-field.jsx';

const fieldClassName =
  'mt-[7px] h-[42px] w-full rounded-[9px] border border-[#d8e0eb] bg-white px-3 py-[11px] text-[13px] text-[#1d2c42] focus-visible:border-[#176fe0] focus-visible:ring-[3px] focus-visible:ring-[#176fe01a]';
const labelClassName = 'min-w-[150px] flex-1 text-xs font-semibold text-[#53647c]';

export default function ReportFilters({
  period,
  setPeriod,
  supplier,
  setSupplier,
  suppliers,
  term,
  setTerm,
  tab,
}) {
  return (
    <section className="mb-5 flex min-w-0 flex-wrap items-end gap-x-[13px] gap-y-3 print:hidden">
      <label className={labelClassName}>
        Período
        <SelectField
          className={fieldClassName}
          value={period}
          onChange={(event) => setPeriod(event.target.value)}
        >
          <option value="hoje">Hoje</option>
          <option value="mes">Este mês</option>
          <option value="todos">Todo o histórico</option>
        </SelectField>
      </label>
      <label className={labelClassName}>
        Fornecedor
        <SelectField
          className={fieldClassName}
          value={supplier}
          onChange={(event) => setSupplier(event.target.value)}
        >
          <option value="">Todos</option>
          {suppliers.map((row) => (
            <option key={row.id} value={row.id}>
              {row.trade_name || row.legal_name}
            </option>
          ))}
        </SelectField>
      </label>
      <label className={`${labelClassName} min-w-[220px] flex-[2]`}>
        Pesquisar
        <Input
          className={fieldClassName}
          value={term}
          onChange={(event) => setTerm(event.target.value)}
          placeholder={
            tab === 'allocations'
              ? 'Cliente, produto, lote ou NF-e'
              : tab === 'pending'
                ? 'Produto, cliente ou fornecedor'
                : 'NF-e, chave ou fornecedor'
          }
        />
      </label>
    </section>
  );
}
