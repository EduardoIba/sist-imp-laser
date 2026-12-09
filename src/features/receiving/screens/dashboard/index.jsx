import React from 'react';
import { useReceiving } from '../../workspace/ReceivingProvider.jsx';
import ReceivingPageHeader from '../../layout/ReceivingPageHeader.jsx';
import NotesTable from '../shared/reports/components/NotesTable.jsx';
import Stat from '../shared/reports/components/Stat.jsx';

export default function DashboardScreen() {
  const { data, openNote, busy } = useReceiving();
  const { notes, alerts } = data;

  return (
    <>
      <ReceivingPageHeader
        title="Painel de conferência"
        description="Acompanhe notas, recebimentos e pendências do módulo."
      />
      <div className="my-4 grid grid-cols-3 gap-4 max-sm:grid-cols-2 max-sm:gap-2">
        <Stat
          label="Notas aguardando conferência"
          value={notes.filter((note) => note.status !== 'received').length}
        />
        <Stat
          label="Conferências concluídas"
          value={notes.filter((note) => note.status === 'received').length}
        />
        <Stat
          label="Divergências ativas"
          value={alerts.filter((row) => row.status === 'open').length}
        />
      </div>
      <section className="min-w-0 rounded-[14px] bg-white p-5.5 px-6 max-[1100px]:p-4.5 max-sm:p-3.5 print:break-inside-avoid">
        <h2 className="mb-3.5 text-[17px] tracking-[-0.015em] font-semibold">Notas recentes</h2>
        <NotesTable notes={notes.slice(0, 10)} open={openNote} busy={busy} />
      </section>
    </>
  );
}
