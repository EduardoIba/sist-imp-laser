import { canRoleAccessScreen, SCREEN } from '@/features/navigation/screens.js';
import { useSidebarNavigation } from '@/features/navigation/use-sidebar-navigation.js';
import { Button } from '@/components/ui/button.jsx';
import React, { useEffect, useState, useRef } from 'react';
import { readPages } from '../workspace/pagination.js';
import { normalizeProductText } from '@/shared/domain/productIdentity.js';
import { Occurrences } from './ReceivingShared.jsx';

export default function BuyerReceivingAlerts({ api, companyId, query }) {
  const { role, navigateTo } = useSidebarNavigation();
  const receivingReports = canRoleAccessScreen(role, SCREEN.RECEIVING_REPORTS);
  const [alerts, setAlerts] = useState(null);
  const [error, setError] = useState('');
  const [saving, setSaving] = useState(false);
  const reload = useRef(null);
  useEffect(() => {
    let revision = 0;
    async function load() {
      const current = ++revision;
      try {
        const data = await readPages((page) =>
          api.rpc(
            'purchase_occurrences',
            { target_company: companyId },
            { ...page, order: 'created_at.desc,id' },
          ),
        );
        if (current === revision) setAlerts(data.filter((row) => row.company_id === companyId));
      } catch {
        if (current === revision) setAlerts(false);
      }
    }
    reload.current = load;
    load();
    const timer = setInterval(load, 60000);
    window.addEventListener('focus', load);
    return () => {
      revision++;
      reload.current = null;
      clearInterval(timer);
      window.removeEventListener('focus', load);
    };
  }, [api, companyId]);

  async function resolve(target, justification) {
    if (saving) return;
    setSaving(true);
    setError('');
    try {
      await api.rpc('resolve_occurrence', { target, justification });
      await reload.current?.();
    } catch (failure) {
      setError(failure.message);
    } finally {
      setSaving(false);
    }
  }
  if (alerts === null) return <p>Carregando ocorrências…</p>;
  if (alerts === false)
    return (
      <p role="alert">
        Falha ao carregar ocorrências.{' '}
        <button onClick={() => reload.current?.()}>Tentar novamente</button>
      </p>
    );
  const visible = alerts.filter((a) =>
    normalizeProductText(
      [
        a.invoice_number,
        a.supplier_name,
        a.product_name,
        a.product_code,
        a.description,
        ...(a.destinations ?? []).flatMap((d) => [d.customer, d.code, d.batch]),
      ].join(' '),
    ).includes(query),
  );
  return (
    <section aria-label="Alertas ativos de conferência">
      <Button
        variant="link"
        onClick={() =>
          navigateTo(receivingReports ? SCREEN.RECEIVING_REPORTS : SCREEN.BUYER_REPORTS)
        }
      >
        {receivingReports ? 'Ver relatórios de conferência' : 'Ver relatórios de compras'}
      </Button>
      {error && <p role="alert">{error}</p>}
      <Occurrences alerts={visible} onResolve={resolve} saving={saving} />
    </section>
  );
}
