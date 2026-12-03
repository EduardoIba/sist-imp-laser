import React from 'react';
import { useReceiving } from '../../workspace/ReceivingProvider.jsx';
import ReceivingCompanySelector from '../../layout/ReceivingCompanySelector.jsx';
import Identify from './components/Identify.jsx';

export default function NewReceivingScreen() {
  const {
    key,
    setKey,
    missing,
    setMissing,
    lookupJob,
    setLookupJob,
    lookup,
    importXml,
    busy,
    loading,
    navigate,
  } = useReceiving();

  return (
    <Identify
      value={key}
      setValue={(value) => {
        setKey(value);
        setMissing(false);
        setLookupJob(null);
      }}
      lookup={lookup}
      importXml={importXml}
      busy={busy || loading}
      missing={missing}
      lookupJob={lookupJob}
      onHistory={() => navigate('history')}
      companySelector={<ReceivingCompanySelector />}
    />
  );
}
