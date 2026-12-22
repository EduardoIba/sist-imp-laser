import { useSectorFilter } from '@/features/navigation/use-sector-filter.js';
import { useMemo } from 'react';
import {
  isPurchased,
  purchasedValue,
  summarizePurchases,
} from '@/features/purchases/domain/purchases.js';
import { purchasePeriod, purchaseReport } from '@/features/purchases/domain/purchaseReports.js';
import { localDate } from '@/features/purchases/domain/whatsapp.js';

export function useDashboard(db) {
  const [filter, setFilter] = useSectorFilter(`buyer.filter`, '');
  const [period, setPeriod] = useSectorFilter(`buyer.period`, 'mes');
  const [reportDates, setReportDates] = useSectorFilter(`buyer.reportDates`, null);
  const [reportSeller, setReportSeller] = useSectorFilter(`buyer.reportSeller`, '');
  const [supplier, setSupplier] = useSectorFilter(`buyer.supplier`, 'Todos');
  const filteredRows = useMemo(
    () =>
      db.requests.filter((row) => {
        const datePrefix =
          period === 'hoje' ? localDate() : period === 'mes' ? localDate().slice(0, 7) : '';
        const effectiveDate = (isPurchased(row) ? row.purchaseDate : row.date) || '';
        return (
          (period !== 'personalizado' ||
            !reportDates ||
            ((!reportDates.from || effectiveDate >= reportDates.from) &&
              (!reportDates.to || effectiveDate <= reportDates.to))) &&
          (!datePrefix || effectiveDate.startsWith(datePrefix)) &&
          (supplier === 'Todos' || row.supplier === supplier) &&
          [row.client, row.sku, row.seller, row.supplier]
            .join(' ')
            .toLowerCase()
            .includes(filter.toLowerCase())
        );
      }),
    [db.requests, filter, period, reportDates, supplier],
  );
  const dashboardReport = purchaseReport(db.requests, {
    ...(period === 'personalizado' && reportDates ? reportDates : purchasePeriod(period)),
    supplier,
    search: filter,
  });
  const { purchases, pending } = summarizePurchases(filteredRows);
  const accounting = dashboardReport.purchases;
  const total =
    accounting.reduce((sum, row) => sum + Math.round(purchasedValue(row) * 100), 0) / 100;
  const by = (field) =>
    Object.entries(
      accounting.reduce((values, row) => {
        const key = row[field] || 'Não informado';
        values[key] = (values[key] || 0) + purchasedValue(row);
        return values;
      }, {}),
    ).sort((left, right) => right[1] - left[1]);

  return {
    filter,
    setFilter,
    period,
    setPeriod,
    reportDates,
    setReportDates,
    reportSeller,
    setReportSeller,
    supplier,
    setSupplier,
    filteredRows,
    dashboardReport,
    purchases,
    pending,
    accounting,
    total,
    by,
  };
}
