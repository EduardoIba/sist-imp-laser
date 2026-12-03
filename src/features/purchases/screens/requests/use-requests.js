import { useEffect, useMemo, useState } from 'react';
import { useConfirm } from '@/components/ui/confirm-provider.jsx';
import { applyRequestAction } from '@/features/purchases/domain/requestActions.js';
import {
  confirmGeneratedOrders,
  returnOrderToWaiting,
} from '@/features/purchases/domain/orderWorkflow.js';
import { deleteRequestBatch } from '@/features/purchases/domain/batchActions.js';
import { generateOrders, purchasedValue } from '@/features/purchases/domain/purchases.js';
import { requestBatchId, requestBatches } from '@/features/purchases/domain/whatsapp.js';
import { printDispatch } from '@/shared/printing/dispatchPrint.js';
import { currency } from '../../utils/format.js';

export function useRequests({
  db,
  screen,
  filteredRows,
  filter,
  period,
  supplier,
  setFilter,
  setPeriod,
  setSupplier,
  updateRecords,
  notify,
  setDb,
  saveCloud,
  setOrderGroups,
  orderGroups,
}) {
  const confirmAction = useConfirm();
  const batches = useMemo(() => requestBatches(db), [db]);
  const [activeBatchId, setActiveBatchId] = useState(
    () => db.activeBatchId || requestBatches(db)[0]?.id || '',
  );
  const [requestsView, setRequestsView] = useState(() =>
    db.activeBatchId || requestBatches(db).length ? 'current' : 'history',
  );
  const [selectedIds, setSelectedIds] = useState([]);
  const [orderVersion, setOrderVersion] = useState(0);

  useEffect(() => {
    setSelectedIds([]);
    setOrderGroups(null);
  }, [screen, period, supplier, filter, activeBatchId, requestsView, setOrderGroups]);

  const activeBatch = batches.find((batch) => batch.id === activeBatchId);
  const rows =
    requestsView === 'current'
      ? filteredRows.filter((row) => requestBatchId(row) === activeBatchId)
      : [];
  const selectedRows = rows.filter((row) => selectedIds.includes(row.id));

  async function cancel(row) {
    if (
      !(await confirmAction(
        'Cancelar esta solicitação? Os valores comprados serão retirados dos indicadores.',
      ))
    )
      return;
    if (
      await updateRecords({
        ...db,
        requests: db.requests.map((request) =>
          request.id === row.id
            ? { ...request, status: 'Cancelado', updatedAt: new Date().toISOString() }
            : request,
        ),
      })
    )
      notify('Solicitação cancelada.');
  }

  async function remove(row) {
    if (
      !(await confirmAction(
        'Excluir a solicitação de ' + row.sku + '? Esta ação não pode ser desfeita.',
      ))
    )
      return;
    if (
      await updateRecords({
        ...db,
        requests: db.requests.filter((request) => request.id !== row.id),
      })
    ) {
      setSelectedIds((previous) => previous.filter((id) => id !== row.id));
      notify('Solicitação excluída.');
    }
  }

  async function printBatch(id) {
    const batch = batches.find((item) => item.id === id);
    if (!batch) return;
    try {
      await printDispatch(batch.rows, { batchLabel: batch.label });
    } catch (error) {
      notify(error.message);
    }
  }

  async function deleteBatch(id) {
    const batch = batches.find((item) => item.id === id);
    if (!batch || batch.legacy) return;
    const value =
      batch.rows.reduce((sum, row) => sum + Math.round(purchasedValue(row) * 100), 0) / 100;
    if (
      !(await confirmAction(
        'Excluir ' +
          batch.label +
          ' inteira, com ' +
          batch.rows.length +
          ' produto(s)? Todos os itens e seus históricos de compra serão apagados. ' +
          currency(value) +
          ' serão retirados dos indicadores. Esta ação não pode ser desfeita.',
      ))
    )
      return;
    try {
      const next = deleteRequestBatch(db, id);
      if (!(await updateRecords(next))) return;
      setActiveBatchId(next.activeBatchId || '');
      setRequestsView('history');
      setSelectedIds([]);
      notify('Solicitação inteira excluída. Indicadores atualizados.');
    } catch (error) {
      notify(error.message);
    }
  }

  function generateOrder() {
    const selected = rows.filter((row) => selectedIds.includes(row.id));
    if (!selected.length) return;
    try {
      setOrderGroups(generateOrders(selected));
      setOrderVersion((version) => version + 1);
    } catch (error) {
      notify(error.message);
    }
  }

  async function openBatch(id) {
    const next = { ...db, activeBatchId: id };
    if (saveCloud) setDb(next);
    else if (!(await updateRecords(next))) return;
    setActiveBatchId(id);
    setRequestsView('current');
    setSelectedIds([]);
    setPeriod('todos');
    setSupplier('Todos');
    setFilter('');
  }

  async function confirmOrders(messages) {
    const next = confirmGeneratedOrders(db, messages);
    if (!(await updateRecords(next)))
      throw new Error(
        'Não foi possível confirmar o pedido. Seus registros foram preservados; tente novamente.',
      );
    setSelectedIds([]);
    notify(
      messages.reduce((sum, message) => sum + (message.requestIds?.length || 1), 0) +
        ' produto(s) com pedido gerado.',
    );
  }

  async function returnOrder(row) {
    try {
      const next = returnOrderToWaiting(db, row.id);
      if (await updateRecords(next)) {
        setSelectedIds([]);
        notify('Pedido marcado para refazer. O produto permanece neste lote.');
      }
    } catch (error) {
      notify(error.message);
    }
  }

  async function bulkApply(action) {
    const ids = selectedRows.map((row) => row.id);
    const next = applyRequestAction(db, ids, action);
    if (!(await updateRecords(next)))
      throw new Error('As alterações não foram salvas. Tente novamente.');
    setSelectedIds((previous) => previous.filter((id) => !ids.includes(id)));
    notify(
      action.type === 'delete'
        ? ids.length + ' solicitações excluídas.'
        : ids.length + ' solicitações atualizadas.',
    );
  }

  return {
    batches,
    activeBatch,
    activeBatchId,
    setActiveBatchId,
    requestsView,
    setRequestsView,
    selectedIds,
    setSelectedIds,
    selectedRows,
    rows,
    orderVersion,
    orderGroups,
    setOrderGroups,
    cancel,
    remove,
    printBatch,
    deleteBatch,
    generateOrder,
    openBatch,
    confirmOrders,
    returnOrder,
    bulkApply,
  };
}
