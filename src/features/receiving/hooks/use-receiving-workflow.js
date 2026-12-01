import { useEffect, useRef, useState } from 'react';
import { useConfirm } from '@/components/ui/confirm-provider.jsx';
import { accessKey, checkedQuantity, validAccessKey } from '../domain/receivingWorkflow.js';

const xmlLimit = 10 * 1024 * 1024;
const fiscalNamespace = 'http://www.portalfiscal.inf.br/nfe';

async function readPages(fetchPage) {
  const pageSize = 500;
  const rows = [];
  for (let offset = 0; ; offset += pageSize) {
    const page = await fetchPage({ limit: pageSize, offset });
    rows.push(...page);
    if (page.length < pageSize) return rows;
  }
}

const selectAll = (api, table, query) =>
  readPages((page) => api.select(table, { ...query, ...page }));

export function useReceivingWorkflow({ api, role, company }) {
  const confirmAction = useConfirm();
  const [screen, setScreen] = useState('new');
  const [data, setData] = useState({
    notes: [],
    products: [],
    suppliers: [],
    alerts: [],
    pending: [],
  });
  const [key, setKey] = useState('');
  const [missing, setMissing] = useState(false);
  const [lookupJob, setLookupJob] = useState(null);
  const [selected, setSelected] = useState(null);
  const [items, setItems] = useState([]);
  const [distribution, setDistribution] = useState([]);
  const [busy, setBusy] = useState(false);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [feedback, setFeedback] = useState('');
  const [dirty, setDirty] = useState(false);
  const running = useRef(false);
  const openingImportedJob = useRef(false);
  const apiRef = useRef(api);
  apiRef.current = api;

  async function loadLists() {
    const current = apiRef.current;
    const [
      notes,
      products,
      suppliers,
      alerts,
      inspections,
      pending,
      fiscalLines,
      physicalLines,
      allocations,
    ] = await Promise.all([
      selectAll(current, 'invoices', { order: 'created_at.desc,id' }),
      selectAll(current, 'products', {
        select: 'id,internal_code,name,unit,package_quantity',
        is_active: 'eq.true',
        order: 'name,id',
      }),
      selectAll(current, 'suppliers', {
        select: 'id,legal_name,trade_name,cnpj,is_active',
        order: 'legal_name,id',
      }),
      selectAll(current, 'occurrences', {
        select: 'id,invoice_id,description,status,resolution_notes,created_at',
        order: 'created_at.desc,id',
      }),
      selectAll(current, 'receiving_inspections', {
        select: 'invoice_id,status,inspector_id,completed_at',
        order: 'invoice_id',
      }),
      readPages((page) =>
        current.rpc(
          'receiving_pending_requests',
          { target_company: company.company_id },
          { ...page, order: 'batch_sequence,created_at,id' },
        ),
      ),
      selectAll(current, 'invoice_items', { select: 'invoice_id,invoiced_quantity' }),
      selectAll(current, 'inspection_items', { select: 'invoice_id,received_quantity' }),
      selectAll(current, 'allocations', { select: 'invoice_id,allocated_quantity' }),
    ]);
    const bySupplier = new Map(suppliers.map((row) => [row.id, row.trade_name || row.legal_name]));
    const byInspection = new Map(inspections.map((row) => [row.invoice_id, row]));
    const summaries = new Map(
      notes.map((row) => [row.id, { fiscal: 0, physical: 0, allocated: 0 }]),
    );
    fiscalLines.forEach((row) => {
      summaries.get(row.invoice_id).fiscal += Number(row.invoiced_quantity || 0);
    });
    physicalLines.forEach((row) => {
      summaries.get(row.invoice_id).physical += Number(row.received_quantity || 0);
    });
    allocations.forEach((row) => {
      summaries.get(row.invoice_id).allocated += Number(row.allocated_quantity || 0);
    });
    const next = {
      products,
      suppliers,
      alerts,
      pending,
      notes: notes.map((note) => ({
        ...note,
        supplierName: bySupplier.get(note.supplier_id) || note.issuer_cnpj,
        inspection: byInspection.get(note.id),
        quantitySummary: summaries.get(note.id),
      })),
    };
    setData(next);
    return next;
  }

  useEffect(() => {
    loadLists()
      .catch((failure) => setError(failure.message))
      .finally(() => setLoading(false));
  }, [company.company_id]);

  useEffect(() => {
    if (!lookupJob?.job_id) return undefined;
    let active = true;
    let timer;
    const poll = async () => {
      try {
        const current = await apiRef.current.rpc('get_sefaz_lookup_status', {
          target_job: lookupJob.job_id,
        });
        if (!active) return;
        setLookupJob(current);
        if (current.status === 'imported' && !openingImportedJob.current) {
          openingImportedJob.current = true;
          setMissing(false);
          const { notes } = await loadLists();
          const note = notes.find((row) => row.id === current.invoice_id);
          if (note) await open(note);
          setLookupJob(null);
          openingImportedJob.current = false;
          return;
        }
        if (current.status === 'failed' || current.status === 'already_imported') return;
        if (current.status === 'summary_waiting_manifest' && !current.next_attempt_at) return;
        timer = setTimeout(poll, 5000);
      } catch {
        if (active) timer = setTimeout(poll, 10000);
      }
    };
    timer = setTimeout(poll, 2500);
    return () => {
      active = false;
      clearTimeout(timer);
    };
  }, [lookupJob?.job_id, company.company_id]);

  useEffect(() => {
    if (!dirty) return undefined;
    const warn = (event) => {
      event.preventDefault();
      event.returnValue = '';
    };
    window.addEventListener('beforeunload', warn);
    return () => window.removeEventListener('beforeunload', warn);
  }, [dirty]);

  async function canLeave() {
    return !dirty || (await confirmAction('Há alterações sem salvar. Sair desta conferência?'));
  }

  async function navigate(next) {
    if (next === screen || !(await canLeave())) return;
    setDirty(false);
    setScreen(next);
    setError('');
    setFeedback('');
    if (next === 'new') {
      setSelected(null);
      setKey('');
      setMissing(false);
    }
  }

  async function open(note) {
    const current = apiRef.current;
    const filter = { invoice_id: 'eq.' + note.id };
    const [original, saved, allocations, inspections] = await Promise.all([
      selectAll(current, 'invoice_items', { ...filter, order: 'item_number' }),
      selectAll(current, 'inspection_items', { ...filter, order: 'id' }),
      selectAll(current, 'distribution_items', {
        ...filter,
        order: 'purchase_request_id,product_id,customer_id',
      }),
      current.select('receiving_inspections', {
        ...filter,
        select: 'status,inspector_id,completed_at',
      }),
    ]);
    const byItem = new Map(saved.map((row) => [row.invoice_item_id, row]));
    setItems(
      original.map((item) => {
        const previous = byItem.get(item.id);
        return {
          ...item,
          productId: previous ? previous.product_id || '' : item.product_id || '',
          received: previous ? String(previous.received_quantity) : '',
          notes: previous?.notes || '',
          substitutionDecision: previous?.substitution_decision || '',
          saved: Boolean(previous),
        };
      }),
    );
    setDistribution(allocations);
    setDirty(false);
    setSelected({ ...note, inspection: inspections[0], canOverride: role === 'administrador' });
    setScreen('inspection');
  }

  async function run(action) {
    if (running.current) return;
    running.current = true;
    setBusy(true);
    setError('');
    setFeedback('');
    try {
      await action();
    } catch (failure) {
      setError(failure.message);
    } finally {
      running.current = false;
      setBusy(false);
    }
  }

  function lookup() {
    run(async () => {
      const value = accessKey(key);
      if (!validAccessKey(value))
        throw new Error(
          'Informe uma chave de acesso vÃ¡lida, com 44 dÃ­gitos e dÃ­gito verificador correto.',
        );
      const [note] = await apiRef.current.select('invoices', {
        access_key: 'eq.' + value,
        limit: 1,
      });
      if (!note) {
        setMissing(true);
        setLookupJob(null);
        const result = await apiRef.current.invokeFunction('sefaz-lookup', {
          action: 'enqueue',
          companyId: company.company_id,
          accessKey: value,
        });
        if (result.job_id) setLookupJob(result);
        else if (result.status === 'already_imported' && result.invoice_id) {
          const [existing] = await apiRef.current.select('invoices', {
            id: 'eq.' + result.invoice_id,
            limit: 1,
          });
          if (existing) await open(existing);
        }
        return;
      }
      setLookupJob(null);
      const supplier = data.suppliers.find((row) => row.id === note.supplier_id);
      await open({
        ...note,
        supplierName: supplier?.trade_name || supplier?.legal_name || note.issuer_cnpj,
      });
    });
  }

  function importXml(file) {
    run(async () => {
      if (file.size > xmlLimit) throw new Error('O XML deve ter atÃ© 10 MiB.');
      const source = await file.text();
      if (missing) {
        const doc = new DOMParser().parseFromString(source, 'application/xml');
        const info = doc.getElementsByTagNameNS(fiscalNamespace, 'infNFe')[0];
        if (info?.getAttribute('Id') !== 'NFe' + accessKey(key))
          throw new Error('O XML deve corresponder Ã  chave consultada.');
      }
      const id = await apiRef.current.rpc('import_invoice_xml', {
        source,
        target_company: company.company_id,
      });
      const { notes } = await loadLists();
      const note = notes.find((row) => row.id === id);
      if (!note) throw new Error('O XML foi gravado. Localize a nota pelo histÃ³rico.');
      await open(note);
      setLookupJob(null);
      setMissing(false);
      setFeedback('XML importado.');
    });
  }

  function save(complete) {
    run(async () => {
      const filled = items.filter((item) => item.received !== '');
      if (complete && filled.length !== items.length)
        throw new Error('Informe a quantidade fÃ­sica de todos os itens, inclusive zero.');
      if (items.some((item) => item.saved && item.received === ''))
        throw new Error('Informe a nova quantidade para o item jÃ¡ salvo, inclusive zero.');
      if (filled.some((item) => !checkedQuantity(item.received)))
        throw new Error('Informe quantidades nÃ£o negativas com atÃ© quatro casas decimais.');
      const substitute = filled.find(
        (item) => item.productId && item.productId !== item.product_id && !item.notes.trim(),
      );
      if (substitute)
        throw new Error(
          'Justifique a substituiÃ§Ã£o em â€œProduto e observaÃ§Ãµesâ€ para ' +
            substitute.description +
            '.',
        );
      const undecidedSubstitution = filled.find(
        (item) =>
          item.productId && item.productId !== item.product_id && !item.substitutionDecision,
      );
      if (undecidedSubstitution)
        throw new Error(
          'Escolha aceitar ou deixar pendente a substituição de ' +
            undecidedSubstitution.description +
            '.',
        );
      await apiRef.current.rpc('save_inspection', {
        note_id: selected.id,
        items: filled.map(({ id, received, productId, notes, substitutionDecision }) => ({
          id,
          received,
          productId,
          notes,
          substitutionDecision,
        })),
        complete,
      });
      setDirty(false);
      const note = complete ? { ...selected, status: 'received' } : selected;
      setSelected(note);
      setFeedback(
        complete ? 'ConferÃªncia finalizada e distribuiÃ§Ã£o registrada.' : 'Rascunho salvo.',
      );
      const { notes } = await loadLists();
      await open(notes.find((row) => row.id === note.id) || note);
    });
  }

  function download() {
    run(async () => {
      const source = await apiRef.current.rpc('get_invoice_xml', { note_id: selected.id });
      if (!source) throw new Error('XML indisponÃ­vel.');
      const url = URL.createObjectURL(new Blob([source], { type: 'application/xml' }));
      const anchor = document.createElement('a');
      anchor.href = url;
      anchor.download = selected.access_key + '.xml';
      anchor.click();
      setTimeout(() => URL.revokeObjectURL(url), 1000);
    });
  }

  const resolve = (target, justification) =>
    run(async () => {
      await apiRef.current.rpc('resolve_occurrence', { target, justification });
      await loadLists();
      setFeedback('OcorrÃªncia resolvida.');
    });
  const openNote = (note) => run(() => open(note));

  return {
    screen,
    setScreen,
    data,
    key,
    setKey,
    missing,
    setMissing,
    lookupJob,
    setLookupJob,
    selected,
    items,
    setItems,
    distribution,
    busy,
    loading,
    error,
    feedback,
    dirty,
    setDirty,
    run,
    loadLists,
    canLeave,
    navigate,
    lookup,
    importXml,
    save,
    download,
    resolve,
    openNote,
  };
}
