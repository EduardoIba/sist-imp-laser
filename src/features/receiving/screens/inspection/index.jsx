import React from 'react';
import { useReceiving } from '../../workspace/ReceivingProvider.jsx';
import Inspection from './components/Inspection.jsx';

export default function InspectionScreen() {
  const {
    selected,
    items,
    change,
    data,
    distribution,
    busy,
    userId,
    review,
    setReview,
    save,
    download,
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
      review={review}
      setReview={setReview}
      save={save}
      download={download}
      change={change}
    />
  );
}
