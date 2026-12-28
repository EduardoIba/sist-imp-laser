import React from 'react';
import {
  Boxes,
  CircleCheck,
  ClipboardList,
  Clock3,
  PackageCheck,
  TriangleAlert,
  TrendingUp,
} from 'lucide-react';
import { number } from '../../../../domain/receivingWorkflow.js';
import Stat from './Stat.jsx';

export default function ReportMetrics({
  go,
  completed,
  filteredPending,
  filteredAlerts,
  quantityTotals,
  pendingDemand,
  excessQuantity,
}) {
  return (
    <>
      <section className="my-5" aria-label="Resumo de conferências">
        <h2 className="mb-3 text-xs font-bold uppercase tracking-[0.08em] text-[#586e8d]">
          Resumo de conferência
        </h2>
        <div className="grid grid-cols-3 gap-4 max-[900px]:grid-cols-2 max-[540px]:grid-cols-1 max-[640px]:gap-2">
          <Stat
            label="Pendências em aberto"
            onClick={go && (() => go('pending'))}
            value={filteredPending.length}
            tone="amber"
            icon={Clock3}
          />
          <Stat
            label="Divergências ativas"
            onClick={go && (() => go('active'))}
            value={filteredAlerts.filter((row) => row.status === 'open').length}
            tone="rose"
            icon={TriangleAlert}
          />
          <Stat
            label="Conferências concluídas"
            onClick={go && (() => go('completed'))}
            value={completed.length}
            tone="green"
            icon={CircleCheck}
          />
        </div>
      </section>
      <section className="my-5" aria-label="Totais de quantidades filtradas">
        <h2 className="mb-3 text-xs font-bold uppercase tracking-[0.08em] text-[#586e8d]">
          Quantidades
        </h2>
        <div className="grid grid-cols-5 gap-4 max-[1000px]:grid-cols-3 max-[640px]:grid-cols-2 max-[640px]:gap-2">
          <Stat
            label="Quantidade fiscal"
            value={number.format(quantityTotals.fiscal)}
            tone="blue"
            icon={ClipboardList}
          />
          <Stat
            label="Quantidade física"
            value={number.format(quantityTotals.physical)}
            tone="violet"
            icon={Boxes}
          />
          <Stat
            label="Quantidade alocada"
            onClick={go && (() => go('allocations'))}
            value={number.format(quantityTotals.allocated)}
            tone="cyan"
            icon={PackageCheck}
          />
          <Stat
            label="Saldo pendente de solicitações"
            onClick={go && (() => go('pending'))}
            value={number.format(pendingDemand)}
            tone="amber"
            icon={Clock3}
          />
          <Stat
            label="Excesso físico"
            onClick={go && (() => go('excess'))}
            value={number.format(excessQuantity)}
            tone="rose"
            icon={TrendingUp}
            className="max-[640px]:col-span-2"
          />
        </div>
      </section>
    </>
  );
}
