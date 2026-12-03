import React from 'react';
import { useReceiving } from '../../workspace/ReceivingProvider.jsx';
import ReceivingCompanySelector from '../../layout/ReceivingCompanySelector.jsx';
import Inspection from './components/Inspection.jsx';

export default function InspectionScreen() {
  const {
    selected,
    items,
    setItems,
    data,
    distribution,
    busy,
    userId,
    setDirty,
    save,
    download,
    navigate,
  } = useReceiving();

  if (!selected) return null;

  return (
    <Inspection
      note={selected}
      items={items}
      products={data.products}
      pending={data.pending}
      rows={distribution}
      alerts={data.alerts}
      busy={busy}
      userId={userId}
      companySelector={<ReceivingCompanySelector />}
      fresh={() => navigate('new')}
      save={save}
      download={download}
      change={(id, field, value) => {
        setDirty(true);
        setItems((previous) =>
          previous.map((item) =>
            item.id === id
              ? {
                  ...item,
                  [field]: value,
                  ...(field === 'productId' ? { substitutionDecision: '' } : {}),
                }
              : item,
          ),
        );
      }}
    />
  );
}
