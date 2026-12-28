import { number } from '../../../../domain/receivingWorkflow.js';
import React from 'react';
import { Button } from '@/components/ui/button.jsx';

export default function Allocations({ report, open }) {
  const { byProduct, setByProduct, allocationHeaders, allocationRows, allocations } = report;
  const groups = new Map();
  for (const [index, cells] of allocationRows.entries()) {
    const key =
      (byProduct ? allocations[index].product_id : allocations[index].customer_id) || cells[1];
    if (!groups.has(key)) groups.set(key, { key, label: cells[1], total: 0, indices: [] });
    const group = groups.get(key);
    group.total += Number(allocations[index].quantity);
    group.indices.push(index);
  }
  return (
    <>
      <div className="mb-4 flex gap-2">
        {['Por cliente', 'Por produto'].map((label, i) => (
          <Button
            key={label}
            variant={byProduct === Boolean(i) ? 'default' : 'outline'}
            aria-pressed={byProduct === Boolean(i)}
            onClick={() => setByProduct(Boolean(i))}
          >
            {label}
          </Button>
        ))}
      </div>
      {allocations.length ? (
        <div className="overflow-x-auto print:overflow-visible">
          <table className="w-full text-left text-xs">
            <thead className="bg-slate-100 text-slate-600">
              <tr>
                {allocationHeaders.map((h) => (
                  <th key={h} className="p-3">
                    {h}
                  </th>
                ))}
              </tr>
            </thead>
            {Array.from(groups.values(), (group) => (
              <tbody key={group.key}>
                <tr className="bg-blue-50 text-left text-blue-900">
                  <th scope="rowgroup" colSpan={allocationHeaders.length} className="p-3">
                    {group.label} · {number.format(group.total)} un.
                  </th>
                </tr>
                {group.indices.map((i) => {
                  const cells = allocationRows[i];
                  const row = allocations[i];
                  return (
                    <tr key={row.kind + row.event_id} className="border-b border-slate-100">
                      {cells.map((cell, j) => (
                        <td className="p-3" key={allocationHeaders[j]}>
                          {j === 6 ? (
                            <button
                              className="cursor-pointer whitespace-nowrap text-blue-700 underline"
                              onClick={() => open(row.note)}
                            >
                              {cell}
                            </button>
                          ) : j === 1 ? (
                            <strong>{cell}</strong>
                          ) : (
                            cell
                          )}
                          {j === 7 && row.observation && (
                            <small className="block max-w-64 break-words text-slate-600">
                              {[row.observation, row.order_reference].filter(Boolean).join(' · ')}
                            </small>
                          )}
                        </td>
                      ))}
                    </tr>
                  );
                })}
              </tbody>
            ))}
          </table>
        </div>
      ) : (
        <p className="py-12 text-center text-sm text-slate-600">Nenhuma alocação encontrada.</p>
      )}
    </>
  );
}
