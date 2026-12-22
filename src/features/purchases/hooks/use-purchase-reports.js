import { useSectorFilter } from '@/features/navigation/use-sector-filter.js';
import { useEffect, useState } from 'react';
import { isPurchased } from '../domain/purchases.js';
import { purchasePeriod, purchaseReport } from '../domain/purchaseReports.js';

export function usePurchaseReports({
  rows,
  seller,
  period,
  supplier,
  search,
  onCustomPeriod,
  savedDates,
  onDatesChange,
}) {
  const [dates, setDates] = useState(() =>
    period === 'personalizado' && savedDates ? savedDates : purchasePeriod(period),
  );
  const [client, setClient] = useSectorFilter(`buyer.report.client`, '');
  const [groupBy, setGroupBy] = useSectorFilter(`buyer.report.groupBy`, 'client');

  useEffect(() => {
    if (period !== 'personalizado') setDates(purchasePeriod(period));
  }, [period]);

  const invalid = dates.from && dates.to && dates.from > dates.to;
  const report = purchaseReport(rows, { ...dates, supplier, client, seller, search });
  const names = (field) =>
    [...new Set(rows.filter(isPurchased).map((row) => row[field]?.trim() || 'Não informado'))].sort(
      (left, right) => left.localeCompare(right, 'pt-BR'),
    );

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
    groupBy,
    setGroupBy,
    invalid,
    report,
    names,
    changeDate,
    summaries,
  };
}
