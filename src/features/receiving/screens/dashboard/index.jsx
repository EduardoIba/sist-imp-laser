import { Button } from '@/components/ui/button.jsx';
import React from 'react';
import { useReceiving } from '../../workspace/ReceivingProvider.jsx';
import ReceivingPageHeader from '../../layout/ReceivingPageHeader.jsx';
import ReceivingCompanySelector from '../../layout/ReceivingCompanySelector.jsx';
import { NoteTable, Stat } from '../shared/reports/ReceivingReports.jsx';

export default function DashboardScreen() {
  const { data, openNote, navigate, busy } = useReceiving();
  const { notes, alerts } = data;

  return (
    <>
      <ReceivingPageHeader
        title="Painel de conferência"
        description="Acompanhe notas, recebimentos e pendências do módulo."
        companySelector={<ReceivingCompanySelector />}
      >
        <Button className="rx-primary" onClick={navigate} disabled={busy}>
          <Plus size={16} /> Nova conferência
        </Button>
      </ReceivingPageHeader>
      <div className="rx-stats rx-stats-three">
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
      <section className="rx-card">
        <h2>Notas recentes</h2>
        <NoteTable notes={notes.slice(0, 10)} open={openNote} busy={busy} />
      </section>
    </>
  );
}
