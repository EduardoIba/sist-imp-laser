import { useEffect, useRef, useState } from 'react';
import { ROLE } from '../../shared/auth/roles.js';

async function loadAlerts(api) {
  return api.select('occurrences', {
    select: 'id,description,status,resolution_notes',
    order: 'created_at.desc',
  });
}

async function loadSupplierNames(api) {
  const rows = await api.select('suppliers', {
    select: 'legal_name',
    is_active: 'eq.true',
    order: 'legal_name',
  });
  return rows.map((row) => row.legal_name);
}

export function usePurchaseCloudData(api, session, role, activeArea, setError, screen) {
  const [workspace, setWorkspace] = useState(null);
  const [loading, setLoading] = useState(Boolean(session));
  const [ready, setReady] = useState(false);
  const revision = useRef(null);
  const saving = useRef(false);
  const supplierNames = useRef(null);

  useEffect(() => {
    if (!session || !role) {
      setWorkspace(null);
      setLoading(Boolean(session));
      setReady(false);
      return undefined;
    }
    let active = true;
    setLoading(true);
    async function load() {
      try {
        const result = [ROLE.INSPECTOR, ROLE.SELLER].includes(role)
          ? null
          : await api.rpc('load_buyer_workspace');
        const [alerts, suppliers] = result
          ? await Promise.all([loadAlerts(api), loadSupplierNames(api)])
          : [[], null];
        if (!active) return;
        revision.current = result?.revision;
        supplierNames.current = suppliers;
        setWorkspace(result ? { ...result.data, alerts, suppliers } : null);
        setReady(true);
      } catch (failure) {
        if (active) setError(failure.message);
      } finally {
        if (active) setLoading(false);
      }
    }
    load();
    return () => {
      active = false;
    };
  }, [api, role, session, setError]);

  useEffect(() => {
    if (!session || !workspace || activeArea !== 'buyer') return undefined;
    let active = true;
    async function refreshAlerts() {
      try {
        const [alerts, suppliers] = await Promise.all([loadAlerts(api), loadSupplierNames(api)]);
        if (active) {
          supplierNames.current = suppliers;
          setWorkspace((previous) => previous && { ...previous, alerts, suppliers });
        }
      } catch (failure) {
        if (active) setError(failure.message);
      }
    }
    window.addEventListener('focus', refreshAlerts);
    refreshAlerts();
    return () => {
      active = false;
      window.removeEventListener('focus', refreshAlerts);
    };
  }, [api, session, activeArea, Boolean(workspace), setError, screen]);

  async function saveBuyer(data, previous) {
    if (saving.current) throw new Error('Aguarde a gravação em andamento.');
    saving.current = true;
    try {
      const { activeBatchId, alerts, ...shared } = data;
      const requestIds = new Set(data.requests.map((row) => row.id));
      const batchIds = new Set((data.imports || []).map((batch) => batch.id));
      const result = await api.rpc('save_buyer_workspace', {
        expected_revision: revision.current,
        payload: { ...shared, imports: data.imports || [] },
        archive_requests: previous.requests
          .filter((row) => !requestIds.has(row.id))
          .map((row) => row.id),
        archive_batches: (previous.imports || [])
          .filter((batch) => !batchIds.has(batch.id))
          .map((batch) => batch.id),
        deactivate_sellers: previous.sellers.filter((name) => !data.sellers.includes(name)),
      });
      revision.current = result.revision;
      const next = {
        ...result.data,
        activeBatchId,
        alerts,
        suppliers: supplierNames.current ?? result.data.suppliers,
      };
      setWorkspace((current) => ({ ...next, alerts: current?.alerts || alerts }));
      return next;
    } finally {
      saving.current = false;
    }
  }

  async function resolve(target, justification) {
    setError('');
    try {
      await api.rpc('resolve_occurrence', { target, justification });
      const alerts = await loadAlerts(api);
      setWorkspace((previous) => ({ ...previous, alerts }));
    } catch (failure) {
      setError(failure.message);
    }
  }

  return { workspace, loading, ready, saveBuyer, resolve };
}
