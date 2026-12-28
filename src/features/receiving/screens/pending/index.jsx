import React from 'react';
import { ROLE } from '@/shared/auth/roles.js';
import { useReceiving } from '../../workspace/ReceivingProvider.jsx';
import ReceivingCompanySelector from '../../layout/ReceivingCompanySelector.jsx';
import ReceivingReports from '../shared/reports/ReceivingReports.jsx';

export default function PendingScreen() {
  const { data, openNote, recordReceipt, resolve, busy, role } = useReceiving();

  return (
    <ReceivingReports
      screen="pending"
      movements={data.movements}
      recordReceipt={recordReceipt}
      notes={data.notes}
      pending={data.pending}
      alerts={data.alerts}
      suppliers={data.suppliers}
      open={openNote}
      resolve={resolve}
      busy={busy}
      canResolve={role === ROLE.ADMINISTRATOR}
      companySelector={<ReceivingCompanySelector />}
    />
  );
}
