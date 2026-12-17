import { useCallback, useEffect, useState } from 'react';
import { toast } from 'sonner';
import { BUYER_TAB_BY_SCREEN, SCREEN_BY_BUYER_TAB } from '@/features/navigation/screens.js';
import { useSidebarNavigation } from '@/features/navigation/use-sidebar-navigation.js';
import { prepareStatus } from '@/features/purchases/domain/purchases.js';
import { getSuppliers } from '@/shared/data/catalogs.js';
import { useDashboard } from '../screens/dashboard/use-dashboard.js';
import { useNewRequest } from '../screens/new-request/use-new-request.js';
import { useRequests } from '../screens/requests/use-requests.js';
import { useSettings } from '../screens/settings/use-settings.js';
import { usePurchasesData } from './use-purchases-data.js';

export function usePurchasesController({
  buyerId,
  cloudData,
  saveCloud,
  sessionError,
  occurrences,
  company,
  companyOptions = [],
  onCompanyChange,
  api,
} = {}) {
  const data = usePurchasesData({ cloudData, saveCloud });
  const filters = useDashboard(data.db);
  const [orderGroups, setOrderGroups] = useState(null);
  const updateRecords = useCallback(
    async (next) => {
      const saved = await data.updateRecords(next);
      if (saved) setOrderGroups(null);
      return saved;
    },
    [data.updateRecords],
  );
  const notify = useCallback((message) => toast(message), []);
  const navigation = useSidebarNavigation();
  const tab = BUYER_TAB_BY_SCREEN[navigation.screen] || 'Painel';
  const setTab = useCallback(
    (nextTab) => {
      const nextScreen = SCREEN_BY_BUYER_TAB[nextTab];
      if (nextScreen) navigation.setActiveScreen(nextScreen);
    },
    [navigation.setActiveScreen],
  );
  const requests = useRequests({
    db: data.db,
    screen: navigation.screen,
    filteredRows: filters.filteredRows,
    filter: filters.filter,
    period: filters.period,
    supplier: filters.supplier,
    setFilter: filters.setFilter,
    setPeriod: filters.setPeriod,
    setSupplier: filters.setSupplier,
    updateRecords,
    notify,
    setDb: data.setDb,
    saveCloud: data.saveCloud,
    setOrderGroups,
    orderGroups,
  });
  const newRequest = useNewRequest({
    db: data.db,
    updateRecords,
    notify,
    setTab,
    setActiveBatchId: requests.setActiveBatchId,
    setRequestsView: requests.setRequestsView,
    setSelectedIds: requests.setSelectedIds,
    setOrderGroups,
    setPeriod: filters.setPeriod,
    setSupplier: filters.setSupplier,
    setFilter: filters.setFilter,
  });
  const settings = useSettings({
    db: data.db,
    updateRecords,
    notify,
    editing: newRequest.editing,
    form: newRequest.form,
    setForm: newRequest.setForm,
    selectedSupplier: filters.supplier,
    setSupplier: filters.setSupplier,
  });
  const changeStatus = (row, status) => newRequest.edit(prepareStatus(row, status));
  const setSelectedIds = requests.setSelectedIds;
  const setRequestsView = requests.setRequestsView;
  const activeBatchId = requests.activeBatchId;
  const setEditing = newRequest.setEditing;
  const setForm = newRequest.setForm;
  const empty = newRequest.empty;
  const setReportSeller = filters.setReportSeller;
  const handleSidebarNavigation = useCallback(
    (nextScreen) => {
      const nextTab = BUYER_TAB_BY_SCREEN[nextScreen];
      if (!nextTab) return;
      setSelectedIds([]);
      setOrderGroups(null);
      if (nextTab === 'Relatórios') setReportSeller('');
      if (nextTab === 'Solicitações') setRequestsView(activeBatchId ? 'current' : 'history');
      if (nextTab === 'Nova solicitação') {
        setEditing(null);
        setForm(empty());
      }
    },
    [
      activeBatchId,
      empty,
      setEditing,
      setForm,
      setOrderGroups,
      setReportSeller,
      setRequestsView,
      setSelectedIds,
    ],
  );
  useEffect(
    () => navigation.registerNavigationHandler(handleSidebarNavigation),
    [handleSidebarNavigation, navigation.registerNavigationHandler],
  );

  return {
    ...data,
    ...filters,
    ...requests,
    ...newRequest,
    ...settings,
    suppliers: getSuppliers(data.db),
    tab,
    setTab,
    updateRecords,
    notify,
    changeStatus,
    buyerId,
    sessionError,
    occurrences,
    company,
    companyOptions,
    onCompanyChange,
    api,
  };
}
