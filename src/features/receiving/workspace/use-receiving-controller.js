import { useCallback, useEffect, useLayoutEffect, useRef, useState } from 'react';
import { useBlocker } from 'react-router';
import { useConfirm } from '@/components/ui/confirm-provider.jsx';
import {
  RECEIVING_VIEW_BY_SCREEN,
  SCREEN,
  SCREEN_BY_RECEIVING_VIEW,
} from '@/features/navigation/screens.js';
import { useSidebarNavigation } from '@/features/navigation/use-sidebar-navigation.js';
import { useNewReceiving } from '../screens/new/use-new-receiving.js';
import { useInspection } from '../screens/inspection/use-inspection.js';
import { useReceivingData } from './use-receiving-data.js';

export function useReceivingController({ api, role, company }) {
  const navigation = useSidebarNavigation();
  const [screen, setScreen] = useState('new');
  const preserveInspectionRouteChange = useRef(false);
  const data = useReceivingData({ api, company });
  const inspection = useInspection({
    pending: data.data.pending,
    api,
    role,
    run: data.run,
    loadLists: data.loadLists,
    setFeedback: data.setFeedback,
  });
  const openInspection = async (note) => {
    await inspection.open(note);
    setScreen('inspection');
    if (navigation.screen !== SCREEN.RECEIVING_NEW) {
      preserveInspectionRouteChange.current = true;
      navigation.setActiveScreen(SCREEN.RECEIVING_NEW);
    }
  };
  const intake = useNewReceiving({
    api,
    company,
    data: data.data,
    loadLists: data.loadLists,
    run: data.run,
    open: openInspection,
    setFeedback: data.setFeedback,
  });
  const confirmAction = useConfirm();
  const confirmActionRef = useRef(confirmAction);
  confirmActionRef.current = confirmAction;
  const blocker = useBlocker(
    ({ currentLocation, nextLocation, historyAction }) =>
      inspection.dirty &&
      historyAction === 'POP' &&
      currentLocation.pathname !== nextLocation.pathname,
  );
  const blockerRef = useRef(blocker);
  blockerRef.current = blocker;

  useEffect(() => {
    if (blocker.state !== 'blocked') return undefined;
    let active = true;
    confirmActionRef
      .current('Há alterações sem salvar. Sair desta conferência?')
      .then((confirmed) => {
        if (!active) return;
        if (confirmed) blockerRef.current.proceed();
        else blockerRef.current.reset();
      });
    return () => {
      active = false;
    };
  }, [blocker.location?.key, blocker.state]);

  async function canLeave() {
    return (
      !inspection.dirty ||
      (await confirmAction('Há alterações sem salvar. Sair desta conferência?'))
    );
  }

  const canLeaveRef = useRef(null);
  canLeaveRef.current = canLeave;
  const navigationGuard = useCallback(() => canLeaveRef.current(), []);
  useEffect(
    () => navigation.registerNavigationGuard(navigationGuard),
    [navigationGuard, navigation.registerNavigationGuard],
  );
  useEffect(
    () => navigation.setNavigationBusy(data.busy),
    [data.busy, navigation.setNavigationBusy],
  );

  const resetForNewScreen = useCallback(() => {
    inspection.setDirty(false);
    inspection.clearSelection();
    intake.reset();
  }, [inspection.clearSelection, inspection.setDirty, intake.reset]);
  const handleSidebarNavigation = useCallback(
    (nextScreen) => {
      preserveInspectionRouteChange.current = false;
      const nextView = RECEIVING_VIEW_BY_SCREEN[nextScreen];
      if (!nextView) return;
      setScreen(nextView);
      inspection.setDirty(false);
      data.setError('');
      data.setFeedback('');
      if (nextView === 'new') resetForNewScreen();
    },
    [data.setError, data.setFeedback, inspection.setDirty, resetForNewScreen],
  );
  useEffect(
    () => navigation.registerNavigationHandler(handleSidebarNavigation),
    [handleSidebarNavigation, navigation.registerNavigationHandler],
  );
  useLayoutEffect(() => {
    const next = RECEIVING_VIEW_BY_SCREEN[navigation.screen];
    if (!next) return;
    if (next === 'new' && preserveInspectionRouteChange.current) return;
    if (next !== 'new') preserveInspectionRouteChange.current = false;
    setScreen(next);
    inspection.setDirty(false);
    data.setError('');
    data.setFeedback('');
    // Sidebar and header navigation already reset the form before the route commits.
    // Only reset here when the route itself opens the form (e.g. browser Back).
    if (next === 'new' && screen !== 'new') resetForNewScreen();
  }, [navigation.screen]);

  async function navigate(next) {
    if (next === screen || !(await canLeave())) return;
    preserveInspectionRouteChange.current = false;
    const nextScreen = SCREEN_BY_RECEIVING_VIEW[next];
    if (!nextScreen) return;
    inspection.setDirty(false);
    navigation.setActiveScreen(nextScreen);
    setScreen(next);
    data.setError('');
    data.setFeedback('');
    if (next === 'new') resetForNewScreen();
  }

  const openNote = (note) => data.run(() => openInspection(note));
  const resolve = (target, justification) =>
    data.run(async () => {
      await api.rpc('resolve_occurrence', { target, justification });
      await data.loadLists();
      data.setFeedback('Ocorrência resolvida.');
    });

  return {
    ...data,
    ...inspection,
    ...intake,
    screen,
    canLeave,
    navigate,
    openNote,
    recordReceipt: (fields, close) =>
      data.run(async () => {
        try {
          await api.rpc('record_late_receipt', { ...fields, target_company: company.company_id });
        } catch (error) {
          close();
          throw new Error(
            /^(Saldo insuficiente|Falta indisponível|Operação já registrada|Informe uma quantidade)/.test(
              error.message,
            )
              ? error.message
              : 'Não foi possível confirmar o recebimento. Atualize as pendências antes de repetir.',
          );
        }
        close();
        try {
          await data.loadLists();
        } catch {
          throw new Error('Recebimento registrado. Recarregue a página para atualizar os saldos.');
        }
        data.setFeedback('Recebimento posterior registrado.');
      }),
    resolve,
  };
}
