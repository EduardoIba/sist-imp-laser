import React from 'react';
import { SonnerAlert } from '@/components/ui/sonner-alert.jsx';
import ReceivingReports from '../screens/shared/reports/ReceivingReports.jsx';
import { useBuyerReceivingReports } from '../hooks/use-buyer-receiving-reports.js';
import './receiving.css';

export default function BuyerReceivingReports({ api, company }) {
  const { data, error, resolve } = useBuyerReceivingReports(api, company.company_id);
  return (
    <section className="panel buyer-receiving-reports">
      <h2>Relatórios de Conferência</h2>
      <ReceivingReports
        screen="history"
        notes={data.notes}
        pending={data.pending}
        alerts={data.alerts}
        suppliers={data.suppliers}
        open={() => {}}
        resolve={resolve}
        busy={false}
        readOnly
      />
      {error && <SonnerAlert message={error} />}
    </section>
  );
}
