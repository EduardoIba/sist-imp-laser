import { useCallback, useEffect, useState } from 'react';

export function useSefazCertificate({ api, companyId }) {
  const [status, setStatus] = useState(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [feedback, setFeedback] = useState('');

  const refresh = useCallback(async () => {
    if (!companyId) return;
    setStatus(await api.rpc('get_sefaz_certificate_status', { target_company: companyId }));
  }, [api, companyId]);

  useEffect(() => {
    let active = true;
    if (!companyId) return undefined;
    api
      .rpc('get_sefaz_certificate_status', { target_company: companyId })
      .then((result) => active && setStatus(result))
      .catch((failure) => active && setError(failure.message))
      .finally(() => active && setBusy(false));
    return () => {
      active = false;
    };
  }, [api, companyId]);

  async function upload(file, password) {
    if (!file || !password) throw new Error('Selecione certificado e informe a senha.');
    if (!/\.(pfx|p12)$/i.test(file.name)) throw new Error('Use arquivo .pfx ou .p12.');
    if (file.size > 8 * 1024 * 1024) throw new Error('Certificado excede limite seguro de 8 MiB.');
    const bytes = new Uint8Array(await file.arrayBuffer());
    let binary = '';
    for (let offset = 0; offset < bytes.length; offset += 0x8000)
      binary += String.fromCharCode(...bytes.subarray(offset, offset + 0x8000));
    const pfxBase64 = btoa(binary);
    setBusy(true);
    setError('');
    setFeedback('');
    try {
      const result = await api.invokeFunction('sefaz-management', {
        action: 'upload_certificate',
        companyId,
        filename: file.name,
        pfxBase64,
        password,
      });
      setFeedback('Certificado validado e armazenado com segurança.');
      await refresh();
      return result;
    } catch (failure) {
      setError(failure.message);
      throw failure;
    } finally {
      setBusy(false);
    }
  }

  async function testConnection(accessKey, environment) {
    setBusy(true);
    setError('');
    setFeedback('');
    try {
      const result = await api.invokeFunction('sefaz-management', {
        action: 'test_connection',
        companyId,
        accessKey,
        environment,
      });
      setFeedback(result.message || 'Conexão mTLS e autenticação SEFAZ verificadas.');
      return result;
    } catch (failure) {
      setError(failure.message);
      throw failure;
    } finally {
      setBusy(false);
    }
  }

  async function saveAutomation(settings) {
    setBusy(true);
    setError('');
    setFeedback('');
    try {
      const result = await api.rpc('set_sefaz_automation', {
        target_company: companyId,
        consultation_on: settings.consultationEnabled,
        science_on: settings.scienceEnabled,
        confirmation_on: settings.confirmationEnabled,
        production_on: settings.productionEnabled,
        fiscal_name: settings.fiscalName,
        fiscal_role: settings.fiscalRole,
        authorization_note: settings.authorizationNote,
        blocking_occurrences: settings.blockingOccurrences,
      });
      setStatus(result);
      setFeedback('Configuração fiscal salva e auditada.');
      return result;
    } catch (failure) {
      setError(failure.message);
      throw failure;
    } finally {
      setBusy(false);
    }
  }

  return { status, busy, error, feedback, upload, testConnection, saveAutomation, refresh };
}
