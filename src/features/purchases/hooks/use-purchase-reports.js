import { useEffect, useState } from 'react';
import { isPurchased } from '../domain/purchases.js';
import { purchasePeriod, purchaseReport } from '../domain/purchaseReports.js';

export function usePurchaseReports({
  rows,
  period,
  supplier,
  search,
  onCustomPeriod,
  savedDates,
  onDatesChange,
  initialSeller,
}) {
  const [dates, setDates] = useState(() =>
    period === 'personalizado' && savedDates ? savedDates : purchasePeriod(period),
  );
  const [client, setClient] = useState('');
  const [seller, setSeller] = useState(initialSeller);
  const [groupBy, setGroupBy] = useState('client');

  useEffect(() => {
    if (period !== 'personalizado') setDates(purchasePeriod(period));
  }, [period]);

  const invalid = dates.from && dates.to && dates.from > dates.to;
  const report = purchaseReport(rows, { ...dates, supplier, client, seller, search });
  const names = (field) =>
    [
      ...new Set(rows.filter(isPurchased).map((row) => row[field]?.trim() || 'NÃ£o informado')),
    ].sort((left, right) => left.localeCompare(right, 'pt-BR'));

  function changeDate(field, value) {
    const next = { ...dates, [field]: value };
    setDates(next);
    onDatesChange(next);
    onCustomPeriod();
  }

  const summaries =
    groupBy === 'client'
      ? report.byClient
      : groupBy === 'seller'
        ? report.bySeller
        : report.bySupplier;

  return {
    dates,
    setDates,
    client,
    setClient,
    seller,
    setSeller,
    groupBy,
    setGroupBy,
    invalid,
    report,
    names,
    changeDate,
    summaries,
  };
}
