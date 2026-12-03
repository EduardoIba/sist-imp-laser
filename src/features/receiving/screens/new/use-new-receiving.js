import { useCallback, useEffect, useRef, useState } from 'react';
import { accessKey, validAccessKey } from '../../domain/receivingWorkflow.js';

const xmlLimit = 10 * 1024 * 1024;
const fiscalNamespace = 'http://www.portalfiscal.inf.br/nfe';

export function useNewReceiving({ api, company, data, loadLists, run, open, setFeedback }) {
  const apiRef = useRef(api);
  apiRef.current = api;
  const openingImportedJob = useRef(false);
  const [key, setKey] = useState('');
  const [missing, setMissing] = useState(false);
  const [lookupJob, setLookupJob] = useState(null);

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

  const reset = useCallback(() => {
    setKey('');
    setMissing(false);
  }, []);

  return { key, setKey, missing, setMissing, lookupJob, setLookupJob, lookup, importXml, reset };
}
