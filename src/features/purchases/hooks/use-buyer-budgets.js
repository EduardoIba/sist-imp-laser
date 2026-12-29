import { useEffect, useMemo, useState, useRef } from 'react';
import {
  compareBudget,
  compareExtractedBudgetLines,
  reconcileBudgetCandidates,
} from '../domain/budgetComparison.js';

import { memoryFor } from '../domain/budgetIdentity.js';
const uid = () => globalThis.crypto?.randomUUID?.() || `${Date.now()}-${Math.random()}`;

export function useBuyerBudgets(api, companyId) {
  const [memory, setMemory] = useState([]);
  const [suppliers, setSuppliers] = useState([]);
  const [requests, setRequests] = useState([]);
  const [budgets, setBudgets] = useState([]);
  const [supplierId, setSupplierId] = useState('');
  const [batchIds, setBatchIds] = useState([]);
  const [file, setFile] = useState(null);
  const [extractedLines, setExtractedLines] = useState([]);
  const [extractionBudgetId, setExtractionBudgetId] = useState('');
  const [extractMessage, setExtractMessage] = useState('');
  const [extracting, setExtracting] = useState(false);
  const [activeBudget, setActiveBudget] = useState('');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);

  const previewVersion = useRef(0);
  const loadVersion = useRef(0);
  function selectBudget(id) {
    previewVersion.current++;
    loadVersion.current++;
    setExtracting(false);
    setExtractedLines([]);
    setExtractMessage('');
    setExtractionBudgetId('');
    setFile(null);
    setActiveBudget(id);
  }
  async function previewPdf(getFile, budgetId = '') {
    setExtractedLines([]);
    const version = ++previewVersion.current;
    setExtractionBudgetId(budgetId);
    setExtractMessage('');
    setError('');
    if (!getFile) return setExtracting(false);
    setExtracting(true);
    let readerLoaded = false;
    try {
      const { extractBudgetPdf } = await import('../domain/extractBudgetPdf.js');
      readerLoaded = true;
      const source = await getFile();
      if (version !== previewVersion.current) return;
      const lines = await extractBudgetPdf(source);
      if (version !== previewVersion.current) return;
      if (budgetId) await load(budgetId);
      if (version !== previewVersion.current) return;
      const seen = new Map();
      setExtractedLines(
        lines.map((row) => {
          const source = row.sourceTextBeforeContinuation ?? row.rawText;
          const prefix = row.pageNumber ?? 1;
          const key = prefix + ':' + source;
          const occurrence = (seen.get(key) ?? 0) + 1;
          seen.set(key, occurrence);
          return { ...row, sourceKey: 'pdf:' + prefix + ':' + occurrence + ':' + source };
        }),
      );
      if (!lines.length)
        setExtractMessage(
          'Nenhuma linha tabular identificada. PDF digitalizado ou formato diferente exige transcrição manual.',
        );
    } catch (failure) {
      if (version !== previewVersion.current) return;
      if (
        !readerLoaded ||
        /dynamically imported module|loading chunk|workerSrc|fake worker/i.test(failure.message)
      ) {
        setExtractMessage(
          'Não foi possível carregar o leitor de PDF. Atualize a página e releia o arquivo já anexado ou selecione o PDF novamente.',
        );
        return;
      }
      setExtractMessage('Não foi possível extrair texto do PDF. Revise e transcreva manualmente.');
      setError(failure.message);
    } finally {
      if (version === previewVersion.current) setExtracting(false);
    }
  }

  function preparePdf(nextFile) {
    setFile(nextFile);
    return previewPdf(nextFile ? () => nextFile : null);
  }

  function reprocessPdf(budget) {
    setFile(null);
    return previewPdf(async () => {
      const url = await api.signedObjectUrl('supplier-budgets', budget.storage_path);
      const response = await fetch(url);
      if (!response.ok) throw new Error('Não foi possível baixar o PDF original.');
      return response.blob();
    }, budget.id);
  }

  async function load(preferredBudget = activeBudget) {
    const token = ++loadVersion.current;
    const [vendors, rows, documents, history] = await Promise.all([
      api.select('suppliers', {
        select: 'id,legal_name,trade_name',
        is_active: 'eq.true',
        order: 'legal_name',
      }),
      api.rpc('seller_request_details', { target_company: companyId }),
      api.rpc('list_supplier_budgets', { target_company: companyId }),
      api.rpc('association_memory', { target_company: companyId, source_kind: 'budget' }),
    ]);
    if (token !== loadVersion.current) return;
    if (![vendors, rows, documents, history].every(Array.isArray))
      throw Error('Falha ao atualizar orçamentos.');
    setSuppliers(vendors);
    setRequests(rows);
    setMemory(history);
    setBudgets(documents);
    const doc =
      documents.find((row) => row.id === preferredBudget) ??
      (!supplierId && !batchIds.length ? documents[0] : null);
    if (doc) {
      setSupplierId(doc.supplier_id);
      setBatchIds(doc.batch_ids ?? (doc.batch_id ? [doc.batch_id] : []));
      setActiveBudget(doc.id);
    }
  }

  useEffect(() => {
    setBudgets([]);
    setRequests([]);
    setActiveBudget('');
    setSupplierId('');
    setBatchIds([]);
    load('').catch((failure) => setError(failure.message));
    return () => {
      loadVersion.current++;
      previewVersion.current++;
    };
  }, [api, companyId]);

  useEffect(() => {
    setFile(null);
    setExtractedLines([]);
    setExtractionBudgetId('');
    setExtractMessage('');
  }, [companyId]);

  const scoped = budgets.filter(
    (row) =>
      (!row.company_id || row.company_id === companyId) &&
      row.supplier_id === supplierId &&
      (row.batch_ids ?? [row.batch_id]).length === batchIds.length &&
      (row.batch_ids ?? [row.batch_id]).every((id) => batchIds.includes(id)),
  );
  const selected = file ? null : (scoped.find((row) => row.id === activeBudget) ?? scoped[0]);
  const supplierRequests = requests.filter(
    (row) =>
      row.supplier_id === supplierId &&
      (!row.company_id || row.company_id === companyId) &&
      row.batch_id,
  );
  const supplierLots = [...new Map(supplierRequests.map((row) => [row.batch_id, row])).values()];
  const {
    demand: matchedRequests,
    quoted,
    lines: compared,
    missing,
  } = useMemo(() => compareBudget(selected, requests), [selected, requests]);
  const { comparedCandidates, manualSources } = useMemo(() => {
    const manualSources = new Map();
    const candidates = compareExtractedBudgetLines(
      extractedLines,
      matchedRequests.map((row) => ({ ...row, alreadyQuoted: quoted?.get(row.id) })),
      memoryFor(memory, companyId, selected?.supplier_id),
    );
    return {
      comparedCandidates: reconcileBudgetCandidates(
        candidates,
        selected?.items || [],
        manualSources,
      ),
      manualSources,
    };
  }, [extractedLines, matchedRequests, memory, selected, companyId]);

  async function upload(event) {
    event.preventDefault();
    if (extracting) return;
    if (
      !batchIds.length ||
      batchIds.some((id) => !supplierLots.some((row) => row.batch_id === id))
    ) {
      setError('Selecione o lote correspondente ao orçamento.');
      return;
    }
    if (!file || file.type !== 'application/pdf' || file.size > 10 * 1024 * 1024) {
      setError('Selecione um PDF de até 10 MiB.');
      return;
    }
    setBusy(true);
    setError('');
    const objectPath = `${companyId}/${uid()}.pdf`;
    try {
      await api.uploadObject('supplier-budgets', objectPath, file);
      let id;
      try {
        id = await api.rpc(
          batchIds.length === 1 ? 'register_supplier_budget' : 'register_budget_lots',
          {
            target_company: companyId,
            target_supplier: supplierId,
            ...(batchIds.length === 1
              ? { target_batch: batchIds[0] }
              : { target_batches: batchIds }),
            object_path: objectPath,
            filename: file.name,
          },
        );
      } catch (failure) {
        // A conexão pode cair depois de o banco registrar o orçamento.
        if (failure.status >= 400 && failure.status < 500 && failure.status !== 408)
          await api.removeObject('supplier-budgets', objectPath).catch(() => {});
        throw failure;
      }
      setActiveBudget(id);
      setExtractionBudgetId(id);
      setFile(null);
      await load(id);
    } catch (failure) {
      setError(failure.message);
    } finally {
      setBusy(false);
    }
  }

  async function confirmLine(candidate, requestId, fields) {
    if (!selected || !requestId || !fields.description.trim() || busy) return;
    setBusy(true);
    setError('');
    try {
      await api.rpc('confirm_supplier_budget_link', {
        target_budget: selected.id,
        target_request: requestId,
        target_item: candidate.id || null,
        line_data: {
          ...fields,
          original: {
            description: candidate.description,
            unit: candidate.unit,
            quantity: candidate.quantity,
            unitPrice: candidate.unitPrice,
            lineTotal: candidate.lineTotal,
            supplierCode: candidate.supplierCode,
          },
          sourceKey: candidate.sourceKey || null,
          sourceText: candidate.rawText || null,
          extractionConfidence: candidate.confidence || null,
        },
      });
      if (candidate.sourceKey)
        setExtractedLines((current) =>
          current.filter((row) => row.sourceKey !== candidate.sourceKey),
        );
      await load(selected.id);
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
    budgets: file ? [] : scoped,
    supplierId,
    setSupplierId: (id) => {
      selectBudget('');
      setSupplierId(id);
    },
    batchIds,
    setBatchIds: (id) => {
      selectBudget('');
      setBatchIds(id);
    },
    file,
    preparePdf,
    extractedLines: comparedCandidates,
    extractionBudgetId,
    extractMessage,
    extracting,
    activeBudget: selected?.id ?? '',
    setActiveBudget: selectBudget,
    error,
    busy,
    selected,
    supplierLots,
    selectedRequests: supplierRequests.filter(
      (row) => batchIds.includes(row.batch_id) && row.status === 'open',
    ),
    matchedRequests,
    compared:
      selected?.id === extractionBudgetId
        ? compared
            .filter((item) => !comparedCandidates.some((candidate) => candidate.id === item.id))
            .map((item) =>
              manualSources.has(item.id)
                ? { ...item, manualSource: manualSources.get(item.id) }
                : item,
            )
        : compared,
    missing,
    upload,
    confirmLine,
    openPdf,
    reprocessPdf,
  };
}
