import { useEffect, useMemo, useState } from 'react';

const uid = () => globalThis.crypto?.randomUUID?.() || `${Date.now()}-${Math.random()}`;

const emptyLine = () => ({
  code: '',
  description: '',
  quantity: '',
  unitPrice: '',
  total: '',
  requestId: '',
  sourceText: '',
  extractionConfidence: '',
  candidateId: '',
});

export function useBuyerBudgets(api, companyId) {
  const [suppliers, setSuppliers] = useState([]);
  const [requests, setRequests] = useState([]);
  const [budgets, setBudgets] = useState([]);
  const [supplierId, setSupplierId] = useState('');
  const [batchId, setBatchId] = useState('');
  const [file, setFile] = useState(null);
  const [extractedLines, setExtractedLines] = useState([]);
  const [extractionBudgetId, setExtractionBudgetId] = useState('');
  const [extractMessage, setExtractMessage] = useState('');
  const [extracting, setExtracting] = useState(false);
  const [activeBudget, setActiveBudget] = useState('');
  const [line, setLine] = useState(emptyLine);
  const [reasons, setReasons] = useState({});
  const [corrections, setCorrections] = useState({});
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);

  async function preparePdf(nextFile) {
    setFile(nextFile);
    setExtractedLines([]);
    setExtractionBudgetId('');
    setExtractMessage('');
    setError('');
    if (!nextFile) return;
    setExtracting(true);
    try {
      const { extractBudgetPdf } = await import('../domain/extractBudgetPdf.js');
      const lines = await extractBudgetPdf(nextFile);
      setExtractedLines(lines.map((row, index) => ({ ...row, candidateId: String(index) })));
      if (!lines.length)
        setExtractMessage(
          'Nenhuma linha tabular identificada. PDF digitalizado ou formato diferente exige transcrição manual.',
        );
    } catch (failure) {
      setExtractMessage('Não foi possível extrair texto do PDF. Revise e transcreva manualmente.');
      setError(failure.message);
    } finally {
      setExtracting(false);
    }
  }

  async function load() {
    const [vendors, rows, documents] = await Promise.all([
      api.select('suppliers', {
        select: 'id,legal_name,trade_name',
        is_active: 'eq.true',
        order: 'legal_name',
      }),
      api.rpc('seller_request_list', { target_company: companyId }),
      api.rpc('list_supplier_budgets', { target_company: companyId }),
    ]);
    setSuppliers(vendors);
    setRequests(rows);
    setBudgets(documents);
    if (!activeBudget && documents.length) setActiveBudget(documents[0].id);
  }

  useEffect(() => {
    load().catch((failure) => setError(failure.message));
  }, [api, companyId]);

  useEffect(() => {
    setFile(null);
    setExtractedLines([]);
    setExtractionBudgetId('');
    setExtractMessage('');
    setLine(emptyLine());
  }, [companyId]);

  const selected = budgets.find((row) => row.id === activeBudget);
  const supplierRequests = requests.filter((row) => row.supplier_id === supplierId && row.batch_id);
  const supplierLots = [...new Map(supplierRequests.map((row) => [row.batch_id, row])).values()];
  const matchedRequests = requests.filter(
    (row) => row.supplier_id === selected?.supplier_id && row.batch_id,
  );
  const compared = useMemo(() => {
    if (!selected) return [];
    const demand = requests.filter(
      (row) => row.supplier_id === selected.supplier_id && row.batch_id,
    );
    return (selected.items || []).map((item) => {
      const request = demand.find((row) => row.id === item.matched_request_id);
      return {
        ...item,
        request,
        commercialDifference: Boolean(
          request && Number(item.quantity) !== Number(request.quantity),
        ),
      };
    });
  }, [selected, requests]);

  async function upload(event) {
    event.preventDefault();
    if (extracting) return;
    if (!file || file.type !== 'application/pdf' || file.size > 10 * 1024 * 1024) {
      setError('Selecione um PDF de atÃ© 10 MiB.');
      return;
    }
    setBusy(true);
    setError('');
    const objectPath = `${companyId}/${uid()}.pdf`;
    try {
      await api.uploadObject('supplier-budgets', objectPath, file);
      try {
        const id = await api.rpc('register_supplier_budget', {
          target_company: companyId,
          target_supplier: supplierId,
          target_batch: batchId || null,
          object_path: objectPath,
          filename: file.name,
        });
        await load();
        setActiveBudget(id);
        setExtractionBudgetId(id);
        setFile(null);
      } catch (failure) {
        await api.removeObject('supplier-budgets', objectPath).catch(() => {});
        throw failure;
      }
    } catch (failure) {
      setError(failure.message);
    } finally {
      setBusy(false);
    }
  }

  async function addLine(event) {
    event.preventDefault();
    if (!selected) return;
    setBusy(true);
    setError('');
    try {
      await api.rpc('add_supplier_budget_item', {
        target_budget: selected.id,
        line_data: {
          lineNumber:
            (selected.items || []).reduce((max, row) => Math.max(max, row.line_number), 0) + 1,
          supplierCode: line.code,
          description: line.description,
          quantity: line.quantity || null,
          unitPrice: line.unitPrice || null,
          lineTotal: line.total || null,
          matchedRequestId: line.requestId || null,
          sourceText: line.sourceText || null,
          extractionConfidence: line.extractionConfidence || null,
        },
      });
      if (line.candidateId)
        setExtractedLines((current) =>
          current.filter((row) => row.candidateId !== line.candidateId),
        );
      setLine(emptyLine());
      await load();
    } catch (failure) {
      setError(failure.message);
    } finally {
      setBusy(false);
    }
  }

  async function decide(item, decision) {
    setBusy(true);
    setError('');
    try {
      await api.rpc('decide_supplier_budget_item', {
        target: item.id,
        decision_value: decision,
        justification: reasons[item.id] || '',
        corrected_data: corrections[item.id] || {},
      });
      await load();
    } catch (failure) {
      setError(failure.message);
    } finally {
      setBusy(false);
    }
  }

  async function openPdf(budget) {
    try {
      window.open(
        await api.signedObjectUrl('supplier-budgets', budget.storage_path),
        '_blank',
        'noopener',
      );
    } catch (failure) {
      setError(failure.message);
    }
  }

  return {
    suppliers,
    requests,
    budgets,
    supplierId,
    setSupplierId,
    batchId,
    setBatchId,
    file,
    preparePdf,
    extractedLines,
    extractionBudgetId,
    extractMessage,
    extracting,
    activeBudget,
    setActiveBudget,
    line,
    setLine,
    reasons,
    setReasons,
    corrections,
    setCorrections,
    error,
    busy,
    selected,
    supplierLots,
    matchedRequests,
    compared,
    upload,
    addLine,
    decide,
    openPdf,
  };
}
