import { useEffect, useMemo, useState } from 'react';
import {
  compareBudget,
  compareExtractedBudgetLines,
  confirmedBudgetDescriptions,
  reconcileBudgetCandidates,
} from '../domain/budgetComparison.js';

const uid = () => globalThis.crypto?.randomUUID?.() || `${Date.now()}-${Math.random()}`;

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
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);

  async function previewPdf(getFile, budgetId = '') {
    setExtractedLines([]);
    setExtractionBudgetId(budgetId);
    setExtractMessage('');
    setError('');
    if (!getFile) return;
    setExtracting(true);
    try {
      const { extractBudgetPdf } = await import('../domain/extractBudgetPdf.js');
      const source = await getFile();
      const lines = await extractBudgetPdf(source);
      setExtractedLines(
        lines.map((row, index) => ({
          ...row,
          sourceKey: `${row.pageNumber ?? 1}:${index}:${row.rawText}`,
        })),
      );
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
    const [vendors, rows, documents] = await Promise.all([
      api.select('suppliers', {
        select: 'id,legal_name,trade_name',
        is_active: 'eq.true',
        order: 'legal_name',
      }),
      api.rpc('seller_request_details', { target_company: companyId }),
      api.rpc('list_supplier_budgets', { target_company: companyId }),
    ]);
    setSuppliers(vendors);
    setRequests(rows);
    setBudgets(documents);
    setActiveBudget(
      documents.some((row) => row.id === preferredBudget)
        ? preferredBudget
        : documents[0]?.id || '',
    );
  }

  useEffect(() => {
    load().catch((failure) => setError(failure.message));
  }, [api, companyId]);

  useEffect(() => {
    setFile(null);
    setExtractedLines([]);
    setExtractionBudgetId('');
    setExtractMessage('');
  }, [companyId]);

  const selected = budgets.find((row) => row.id === activeBudget);
  const supplierRequests = requests.filter((row) => row.supplier_id === supplierId && row.batch_id);
  const supplierLots = [...new Map(supplierRequests.map((row) => [row.batch_id, row])).values()];
  const {
    demand: matchedRequests,
    lines: compared,
    missing,
  } = useMemo(() => compareBudget(selected, requests), [selected, requests]);
  const comparedCandidates = useMemo(() => {
    const candidates = compareExtractedBudgetLines(
      extractedLines,
      matchedRequests,
      confirmedBudgetDescriptions(budgets, requests, selected?.supplier_id),
    );
    return reconcileBudgetCandidates(candidates, selected?.items || []);
  }, [extractedLines, matchedRequests, budgets, requests, selected]);

  async function upload(event) {
    event.preventDefault();
    if (extracting) return;
    if (!supplierLots.some((row) => row.batch_id === batchId)) {
      setError('Selecione o lote correspondente ao orçamento.');
      return;
    }
    if (!file || file.type !== 'application/pdf' || file.size > 10 * 1024 * 1024) {
      setError('Selecione um PDF de atÃ© 10 MiB.');
      return;
    }
    setBusy(true);
    setError('');
    const objectPath = `${companyId}/${uid()}.pdf`;
    try {
      await api.uploadObject('supplier-budgets', objectPath, file);
      let id;
      try {
        id = await api.rpc('register_supplier_budget', {
          target_company: companyId,
          target_supplier: supplierId,
          target_batch: batchId,
          object_path: objectPath,
          filename: file.name,
        });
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
    budgets,
    supplierId,
    setSupplierId,
    batchId,
    setBatchId,
    file,
    preparePdf,
    extractedLines: comparedCandidates,
    extractionBudgetId,
    extractMessage,
    extracting,
    activeBudget,
    setActiveBudget,
    error,
    busy,
    selected,
    supplierLots,
    matchedRequests,
    compared:
      selected?.id === extractionBudgetId
        ? compared.filter(
            (item) => !comparedCandidates.some((candidate) => candidate.id === item.id),
          )
        : compared,
    missing,
    upload,
    confirmLine,
    openPdf,
    reprocessPdf,
  };
}
