import { useEffect, useRef, useState } from 'react';
import { ROLE } from '../../shared/auth/roles.js';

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
        const suppliers = result ? await loadSupplierNames(api) : null;
        if (!active) return;
        revision.current = result?.revision;
        supplierNames.current = suppliers;
        setWorkspace(result ? { ...result.data, suppliers } : null);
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
    async function refreshSuppliers() {
      try {
        const suppliers = await loadSupplierNames(api);
        if (active) {
          supplierNames.current = suppliers;
          setWorkspace((previous) => previous && { ...previous, suppliers });
        }
      } catch (failure) {
        if (active) setError(failure.message);
      }
    }
    window.addEventListener('focus', refreshSuppliers);
    refreshSuppliers();
    return () => {
      active = false;
      window.removeEventListener('focus', refreshSuppliers);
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
        suppliers: supplierNames.current ?? result.data.suppliers,
      };
      setWorkspace(next);
      return next;
    } finally {
      saving.current = false;
    }
  }

  return { workspace, loading, ready, saveBuyer };
}
