import { useCallback, useEffect, useRef, useState } from 'react';
import { accessKey, validAccessKey } from '../../domain/receivingWorkflow.js';

import { fiscalRequest } from '../../../../../supabase/functions/meudanfe-lookup/errors.mjs';
const xmlLimit = 10 * 1024 * 1024;
const fiscalNamespace = 'http://www.portalfiscal.inf.br/nfe';

export function useNewReceiving({ api, company, data, loadLists, run, open, setFeedback }) {
  const apiRef = useRef(api);
  apiRef.current = api;
  const currentCompany = useRef(company.company_id);
  currentCompany.current = company.company_id;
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
        if (['imported', 'already_imported'].includes(current.status) && current.invoice_id) {
          const note = await findInvoice('id', current.invoice_id);
          if (!active) return;
          await openInvoice(note);
          if (active) {
            setMissing(false);
            setLookupJob(null);
          }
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

  async function findInvoice(field, value) {
    const [note] = await apiRef.current.select('invoices', {
      [field]: 'eq.' + value,
      or: `(company_id.eq.${company.company_id},company_id.is.null)`,
      limit: 1,
    });
    return note;
  }

  async function openInvoice(note) {
    if (!note) throw new Error('NF-e gravada. Localize a nota no histórico.');
    const supplier = data.suppliers.find((row) => row.id === note.supplier_id);
    await open({
      ...note,
      supplierName: supplier?.trade_name || supplier?.legal_name || note.issuer_cnpj,
    });
  }

  function lookup(provider = 'meudanfe-lookup') {
    run(async () => {
      const value = accessKey(key);
      if (!validAccessKey(value))
        throw new Error(
          'Informe uma chave de acesso válida, com 44 dígitos e dígito verificador correto.',
        );
      setLookupJob(null);
      const note = await findInvoice('access_key', value);
      if (currentCompany.current !== company.company_id) return;
      if (note) return openInvoice(note);
      setMissing(true);
      const invoke = () =>
        apiRef.current.invokeFunction(provider, {
          action: 'enqueue',
          companyId: company.company_id,
          accessKey: value,
        });
      const result = await (provider === 'meudanfe-lookup' ? fiscalRequest(invoke) : invoke());
      if (currentCompany.current !== company.company_id) return;
      if (result.job_id) setLookupJob(result);
      else if (result.invoice_id) {
        await openInvoice(await findInvoice('id', result.invoice_id));
        setMissing(false);
      } else throw new Error('A consulta não retornou uma NF-e.');
    });
  }

  function importXml(file) {
    run(async () => {
      if (file.size > xmlLimit) throw new Error('O XML deve ter até 10 MiB.');
      const source = await file.text();
      if (missing) {
        const doc = new DOMParser().parseFromString(source, 'application/xml');
        const info = doc.getElementsByTagNameNS(fiscalNamespace, 'infNFe')[0];
        if (info?.getAttribute('Id') !== 'NFe' + accessKey(key))
          throw new Error('O XML deve corresponder à chave consultada.');
      }
      const { invoice_id: id } = await fiscalRequest(() =>
        apiRef.current.rpc('submit_invoice_xml', {
          source,
          target_company: company.company_id,
        }),
      );
      if (currentCompany.current !== company.company_id) return;
      const { notes } = await loadLists();
      const note = notes.find((row) => row.id === id);
      if (!note) throw new Error('O XML foi gravado. Localize a nota pelo histórico.');
      await open(note);
      setLookupJob(null);
      setMissing(false);
      setFeedback('XML importado.');
    });
  }

  const reset = useCallback(() => {
    setKey('');
    setMissing(false);
    setLookupJob(null);
  }, []);

  return { key, setKey, missing, setMissing, lookupJob, setLookupJob, lookup, importXml, reset };
}
