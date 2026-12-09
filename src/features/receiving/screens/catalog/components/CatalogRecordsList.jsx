import React from 'react';
import { Input } from '@/components/ui/input.jsx';
import { Search } from 'lucide-react';

const cardClassName =
  'min-w-0 rounded-[14px] bg-white p-[22px] px-6 max-[1100px]:p-[18px] max-[640px]:p-[14px]';

export default function CatalogRecordsList({
  title,
  records,
  columns,
  search,
  onSearch,
  placeholder,
  loading,
  error,
  emptyMessage,
}) {
  return (
    <section className={`${cardClassName} mt-4`}>
      <div className="mb-4 flex flex-wrap items-end justify-between gap-3">
        <div>
          <h2 className="text-[17px] font-semibold tracking-[-0.015em]">{title}</h2>
          <p className="mt-1 text-xs text-[#657c9a]">
            {records.length} {records.length === 1 ? 'registro' : 'registros'}
          </p>
        </div>
        <label className="w-full max-w-[360px] text-xs font-semibold text-[#435b7c]">
          Buscar neste cadastro
          <span className="mt-1 flex h-[42px] items-center gap-2 rounded-[9px] border border-[#d8e0eb] bg-white px-3 text-[#617c9d] focus-within:border-[#176fe0] focus-within:ring-[3px] focus-within:ring-[#176fe01a]">
            <Search size={15} aria-hidden="true" />
            <Input
              className="h-full min-w-0 border-0 bg-transparent px-0 text-[13px] text-[#172640] shadow-none focus-visible:ring-0"
              value={search}
              onChange={(event) => onSearch(event.target.value)}
              placeholder={placeholder}
            />
          </span>
        </label>
      </div>

      {error && (
        <p className="mb-3 rounded-lg bg-rose-50 p-3 text-sm text-rose-700" role="alert">
          {error}
        </p>
      )}
      <div className="min-w-0 overflow-x-auto">
        <table className="w-full border-separate border-spacing-0 text-xs">
          <thead>
            <tr>
              {columns.map((column, index) => (
                <th
                  key={column.label}
                  className={`whitespace-nowrap bg-[#eef3fb] p-[11px_10px] text-left text-[10px] font-semibold uppercase text-[#586e8d] ${index === 0 ? 'rounded-l-md' : ''} ${index === columns.length - 1 ? 'rounded-r-md' : ''}`}
                >
                  {column.label}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {!loading && records.map((record) => (
              <tr key={record.id} className="last:[&>td]:border-b-0">
                {columns.map((column) => (
                  <td key={column.label} className="border-b border-[#eff3fa] p-3 align-middle">
                    {column.render(record)}
                  </td>
                ))}
              </tr>
            ))}
          </tbody>
        </table>
        {loading ? (
          <p className="p-4 py-10 text-center text-[13px] text-[#586e8d]">Carregando cadastros…</p>
        ) : !records.length ? (
          <p className="p-4 py-10 text-center text-[13px] text-[#586e8d]">{emptyMessage}</p>
        ) : null}
      </div>
    </section>
  );
}
