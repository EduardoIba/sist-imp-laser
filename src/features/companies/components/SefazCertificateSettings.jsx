import { Button } from '@/components/ui/button.jsx';
import { Input } from '@/components/ui/input.jsx';
import { Textarea } from '@/components/ui/textarea.jsx';
import { CheckboxField } from '@/components/ui/checkbox.jsx';
import { SelectField } from '@/components/ui/select-field.jsx';
import { SonnerAlert } from '@/components/ui/sonner-alert.jsx';
import React, { useEffect, useState } from 'react';
import { useSefazCertificate } from '../hooks/use-sefaz-certificate.js';

const blankAuthorization = {
  consultationEnabled: true,
  scienceEnabled: false,
  confirmationEnabled: false,
  productionEnabled: false,
  fiscalName: '',
  fiscalRole: '',
  authorizationNote: '',
  blockingOccurrences: ['unknown_product', 'substitution', 'packaging'],
};

const fieldClassName =
  'box-border min-h-[42px] w-full max-w-full min-w-0 rounded-[9px] border border-[#d0d5dd] bg-white px-3 py-[9px] text-sm';
const formClassName =
  'grid min-w-0 grid-cols-2 gap-[13px] border-t border-[#eaecf0] py-4 max-[700px]:grid-cols-1';
const labelClassName = 'grid min-w-0 gap-[6px] text-sm font-semibold text-[#34445b]';
const primaryButtonClassName =
  'min-h-[42px] justify-self-start rounded-lg border border-[#146fe5] bg-[#146fe5] px-4 py-[11px] font-semibold text-white hover:bg-[#0e5fc9]';
const secondaryButtonClassName =
  'min-h-[42px] justify-self-start rounded-lg border border-[#d6deeb] bg-white px-[14px] py-2.5 font-semibold text-[#34445b] hover:bg-[#f5f8fc]';

export default function SefazCertificateSettings({ api, company }) {
  const { status, busy, error, feedback, upload, testConnection, saveAutomation } =
    useSefazCertificate({ api, companyId: company?.company_id });
  const [password, setPassword] = useState('');
  const [certificateFileName, setCertificateFileName] = useState('');
  const [accessKey, setAccessKey] = useState('');
  const [environment, setEnvironment] = useState('homologation');
  const [settings, setSettings] = useState(blankAuthorization);
  const [candidates, setCandidates] = useState([]);
  const [approvalReasons, setApprovalReasons] = useState({});
  const [candidateFeedback, setCandidateFeedback] = useState('');
  const [candidateError, setCandidateError] = useState('');
  const [history, setHistory] = useState({
    manifestations: [],
    connection_tests: [],
    administrative: [],
  });
  const automation = status?.automation;

  async function loadCandidates() {
    if (!company?.company_id) return;
    const rows = await api.rpc('list_sefaz_confirmation_candidates', {
      target_company: company.company_id,
    });
    setCandidates(rows || []);
  }
  async function loadHistory() {
    if (!company?.company_id) return;
    const result = await api.rpc('list_sefaz_history', { target_company: company.company_id });
    setHistory(result || { manifestations: [], connection_tests: [], administrative: [] });
  }

  useEffect(() => {
    if (!automation) return;
    setSettings({
      consultationEnabled: automation.consultation_enabled !== false,
      scienceEnabled: Boolean(automation.science_enabled),
      confirmationEnabled: Boolean(automation.confirmation_enabled),
      productionEnabled: Boolean(automation.production_events_enabled),
      fiscalName: automation.fiscal_authorized_by || '',
      fiscalRole: automation.fiscal_authorized_role || '',
      authorizationNote: '',
      blockingOccurrences:
        automation.confirmation_blocking_occurrences || blankAuthorization.blockingOccurrences,
    });
  }, [
    status?.company_id,
    automation?.consultation_enabled,
    automation?.science_enabled,
    automation?.confirmation_enabled,
    automation?.production_events_enabled,
  ]);

  useEffect(() => {
    loadCandidates().catch(() => setCandidates([]));
    loadHistory().catch(() =>
      setHistory({ manifestations: [], connection_tests: [], administrative: [] }),
    );
  }, [
    api,
    company?.company_id,
    automation?.confirmation_enabled,
    automation?.production_events_enabled,
  ]);

  async function handleUpload(event) {
    event.preventDefault();
    const form = event.currentTarget;
    try {
      await upload(form.elements.certificate.files[0], password);
      setPassword('');
      setCertificateFileName('');
      form.reset();
      await loadHistory().catch(() => {});
    } catch {
      // Hook retains a sanitized error for the panel.
    } finally {
      setPassword('');
    }
  }

  async function handleConnectionTest(event) {
    event.preventDefault();
    try {
      await testConnection(accessKey.replace(/\D/g, ''), environment);
    } catch {
      // Hook retains a sanitized error for the panel.
    } finally {
      await loadHistory().catch(() => {});
    }
  }

  async function handleSettings(event) {
    event.preventDefault();
    try {
      await saveAutomation(settings);
      await loadHistory().catch(() => {});
    } catch {
      // Hook retains a sanitized error for the panel.
    }
  }

  async function approveConfirmation(event, invoiceId) {
    event.preventDefault();
    setCandidateError('');
    setCandidateFeedback('');
    try {
      await api.rpc('approve_sefaz_confirmation', {
        target_invoice: invoiceId,
        approval_reason: approvalReasons[invoiceId] || '',
      });
      setCandidateFeedback('Recebimento aprovado. Confirmação foi enfileirada para envio fiscal.');
      setApprovalReasons((current) => ({ ...current, [invoiceId]: '' }));
      await loadCandidates();
      await loadHistory();
    } catch (failure) {
      setCandidateError(failure.message);
    }
  }

  const update = (field, value) => setSettings((current) => ({ ...current, [field]: value }));
  const days = status?.days_to_expiry;
  const expiring = Number.isInteger(days) && days <= 30;

  return (
    <section
      className="col-span-full min-w-0 w-full rounded-[14px] border border-[#e1e8f2] bg-white p-[22px] shadow-[0_8px_24px_#18345b0a] max-[640px]:p-4"
      aria-labelledby="sefaz-certificate-title"
    >
      <header className="mb-4 flex min-w-0 items-start justify-between gap-4 border-b border-[#e7eaf0] pb-4 max-[700px]:block">
        <div>
          <span className="text-[11px] font-bold tracking-[0.09em] text-[#146fe5]">
            CONFIGURAÇÕES / INTEGRAÇÕES / SEFAZ
          </span>
          <h2 id="sefaz-certificate-title" className="my-[5px] text-lg text-[#172640]">
            Certificado digital A1
          </h2>
          <p className="my-1 text-sm text-[#667085]">
            Certificado da empresa recebedora: {company?.legal_name} · {company?.cnpj}
          </p>
        </div>
        <span
          className={`whitespace-nowrap rounded-full px-3 py-1.5 text-[13px] font-bold max-[700px]:mt-2 max-[700px]:inline-block ${status?.status === 'active' ? 'bg-[#dcfae6] text-[#067647]' : status?.status === 'expired' ? 'bg-[#fee4e2] text-[#b42318]' : 'bg-[#f2f4f7] text-[#475467]'}`}
        >
          {status?.status === 'active'
            ? 'Ativo'
            : status?.status === 'expired'
              ? 'Vencido'
              : status?.status === 'not_configured'
                ? 'Não cadastrado'
                : 'Carregando'}
        </span>
      </header>

      {error && <SonnerAlert message={error} />}
      {feedback && <SonnerAlert message={feedback} type="success" />}

      {status?.fingerprint && (
        <dl className="my-4 grid grid-cols-[repeat(auto-fit,minmax(150px,1fr))] gap-3">
          <div className="rounded-[10px] border border-[#eaecf0] p-3">
            <dt className="text-[13px] text-[#667085]">CNPJ titular</dt>
            <dd className="mt-1 font-semibold [overflow-wrap:anywhere]">{status.cnpj}</dd>
          </div>
          <div className="rounded-[10px] border border-[#eaecf0] p-3">
            <dt className="text-[13px] text-[#667085]">Validade</dt>
            <dd className="mt-1 font-semibold [overflow-wrap:anywhere]">
              {new Date(status.expires_at).toLocaleDateString('pt-BR')}
            </dd>
          </div>
          <div className="rounded-[10px] border border-[#eaecf0] p-3">
            <dt className="text-[13px] text-[#667085]">Identificador</dt>
            <dd className="mt-1 font-semibold [overflow-wrap:anywhere]">
              {status.fingerprint.slice(0, 16)}…
            </dd>
          </div>
          <div className="rounded-[10px] border border-[#eaecf0] p-3">
            <dt className="text-[13px] text-[#667085]">Cadastro</dt>
            <dd className="mt-1 font-semibold [overflow-wrap:anywhere]">
              {new Date(status.uploaded_at).toLocaleString('pt-BR')}
            </dd>
          </div>
        </dl>
      )}
      {expiring && (
        <p className="rounded-lg bg-[#fffaeb] px-4 py-3 text-[#b54708]" role="status">
          {days <= 7
            ? 'Alerta de vencimento: 7 dias ou menos.'
            : days <= 15
              ? 'Alerta de vencimento: 15 dias ou menos.'
              : 'Alerta de vencimento: 30 dias ou menos.'}{' '}
          Certificado vence em {days} dia(s). Programe a renovação.
        </p>
      )}

      <form className={formClassName} onSubmit={handleUpload}>
        <h3 className="col-span-full my-1 text-base text-[#172640] max-[700px]:col-span-1">
          {status?.fingerprint ? 'Substituir / renovar certificado' : 'Cadastrar certificado'}
        </h3>
        <label className={labelClassName}>
          Arquivo .pfx ou .p12
          <span className="relative mt-1 flex min-h-11 min-w-0 cursor-pointer items-center gap-3 overflow-hidden rounded-[9px] border border-[#d8e0eb] bg-white p-[5px]">
            <input
              className="peer absolute inset-0 z-10 h-full w-full cursor-pointer opacity-0"
              name="certificate"
              type="file"
              accept=".pfx,.p12,application/x-pkcs12"
              aria-label="Arquivo do certificado A1"
              required
              disabled={busy}
              onChange={(event) =>
                setCertificateFileName(event.target.files?.[0]?.name || '')
              }
            />
            <span className="shrink-0 rounded-md bg-[#edf3fa] px-3 py-[9px] text-[13px] font-semibold text-[#34445b] peer-focus-visible:ring-2 peer-focus-visible:ring-[#176fe0]">
              Selecionar arquivo
            </span>
            <span
              className={`min-w-0 overflow-hidden text-ellipsis whitespace-nowrap text-[13px] ${certificateFileName ? 'text-[#34445b]' : 'text-[#7a889c]'}`}
              aria-live="polite"
            >
              {certificateFileName || 'Nenhum arquivo selecionado'}
            </span>
          </span>
        </label>
        <label className={labelClassName}>
          Senha do certificado
          <Input
            className={fieldClassName}
            type="password"
            autoComplete="new-password"
            value={password}
            onChange={(event) => setPassword(event.target.value)}
            required
            disabled={busy}
          />
        </label>
        <Button
          className={`${primaryButtonClassName} col-span-full max-[700px]:col-span-1`}
          disabled={busy || !company}
        >
          Validar e armazenar
        </Button>
        <small className="col-span-full text-[13px] text-[#667085] max-[700px]:col-span-1">
          Arquivo e senha são enviados ao backend por conexão segura e não ficam salvos no
          navegador.
        </small>
      </form>

      <form className={formClassName} onSubmit={handleConnectionTest}>
        <h3 className="col-span-full my-1 text-base text-[#172640] max-[700px]:col-span-1">
          Testar comunicação com SEFAZ
        </h3>
        <label className={labelClassName}>
          Chave autorizada para consulta
          <Input
            className={fieldClassName}
            inputMode="numeric"
            maxLength={44}
            value={accessKey}
            onChange={(event) => setAccessKey(event.target.value.replace(/\D/g, '').slice(0, 44))}
            required
          />
        </label>
        <label className={labelClassName}>
          Ambiente
          <SelectField
            className={fieldClassName}
            value={environment}
            onChange={(event) => setEnvironment(event.target.value)}
          >
            <option value="homologation">Homologação</option>
            <option value="production">Produção</option>
          </SelectField>
        </label>
        <Button
          type="submit"
          className={`${secondaryButtonClassName} col-span-full max-[700px]:col-span-1`}
          disabled={busy || status?.status !== 'active' || accessKey.length !== 44}
        >
          Testar mTLS e autenticação
        </Button>
        <small className="col-span-full text-[13px] text-[#667085] max-[700px]:col-span-1">
          O teste consulta somente a chave informada. Não envia manifestação fiscal.
        </small>
      </form>

      <form className={formClassName} onSubmit={handleSettings}>
        <h3 className="col-span-full my-1 text-base text-[#172640] max-[700px]:col-span-1">
          Automação fiscal
        </h3>
        <p className="col-span-full text-[13px] text-[#667085] max-[700px]:col-span-1">
          Eventos fiscais iniciam desligados. Produção só pode ser habilitada após autorização
          expressa do responsável fiscal.
        </p>
        <label className="flex items-center gap-2 text-sm font-semibold text-[#34445b]">
          <CheckboxField
            type="checkbox"
            className="size-4 shrink-0"
            checked={settings.consultationEnabled}
            onChange={(event) => update('consultationEnabled', event.target.checked)}
          />{' '}
          Consulta automática de XML da NF-e
        </label>
        <label className="flex items-center gap-2 text-sm font-semibold text-[#34445b]">
          <CheckboxField
            type="checkbox"
            className="size-4 shrink-0"
            checked={settings.scienceEnabled}
            onChange={(event) => update('scienceEnabled', event.target.checked)}
          />{' '}
          Ciência da Emissão quando necessária
        </label>
        <label className="flex items-center gap-2 text-sm font-semibold text-[#34445b]">
          <CheckboxField
            type="checkbox"
            className="size-4 shrink-0"
            checked={settings.confirmationEnabled}
            onChange={(event) => update('confirmationEnabled', event.target.checked)}
          />{' '}
          Confirmação após recebimento aprovado
        </label>
        <label className="flex items-center gap-2 text-sm font-semibold text-[#34445b]">
          <CheckboxField
            type="checkbox"
            className="size-4 shrink-0"
            checked={settings.productionEnabled}
            onChange={(event) => update('productionEnabled', event.target.checked)}
          />{' '}
          Permitir envio de eventos reais em produção
        </label>
        <label className={labelClassName}>
          Responsável fiscal autorizador
          <Input
            className={fieldClassName}
            value={settings.fiscalName}
            onChange={(event) => update('fiscalName', event.target.value)}
          />
        </label>
        <label className={labelClassName}>
          Função do autorizador
          <Input
            className={fieldClassName}
            value={settings.fiscalRole}
            onChange={(event) => update('fiscalRole', event.target.value)}
          />
        </label>
        <label className={labelClassName}>
          Justificativa / referência da autorização
          <Textarea
            className={fieldClassName}
            value={settings.authorizationNote}
            onChange={(event) => update('authorizationNote', event.target.value)}
            rows={2}
          />
        </label>
        <Button
          className={`${secondaryButtonClassName} col-span-full max-[700px]:col-span-1`}
          disabled={busy}
        >
          Salvar configuração e trilha de autorização
        </Button>
      </form>

      {settings.confirmationEnabled && settings.productionEnabled && (
        <section
          className="grid min-w-0 grid-cols-[minmax(180px,1fr)_minmax(220px,1fr)_auto] items-end gap-[13px] border-t border-[#eaecf0] py-4 max-[700px]:grid-cols-1"
          aria-labelledby="sefaz-confirmation-title"
        >
          <h3 id="sefaz-confirmation-title" className="col-span-full my-1 text-base text-[#172640]">
            Recebimentos aguardando aprovação fiscal
          </h3>
          <p className="col-span-full text-[13px] text-[#667085]">
            Quantidades divergentes, sozinhas, não bloqueiam. Pendências configuradas pela política
            fiscal exigem análise antes da confirmação.
          </p>
          {candidateError && <SonnerAlert message={candidateError} />}
          {candidateFeedback && <SonnerAlert message={candidateFeedback} type="success" />}
          {!candidates.length ? (
            <p className="col-span-full">Nenhum recebimento elegível agora.</p>
          ) : (
            candidates.map((candidate) => (
              <form
                key={candidate.invoice_id}
                className="col-span-full grid min-w-0 grid-cols-[minmax(180px,1fr)_minmax(220px,1fr)_auto] items-end gap-3 rounded-[10px] border border-[#e4e7ec] p-3 max-[700px]:grid-cols-1"
                onSubmit={(event) => approveConfirmation(event, candidate.invoice_id)}
              >
                <div className="grid min-w-0 gap-1">
                  <strong>NF-e {candidate.invoice_number}</strong>
                  <span className="break-words text-[13px] text-[#667085]">
                    Chave {candidate.access_key}
                  </span>
                  <small className="break-words text-[13px] text-[#667085]">
                    Conferência concluída {new Date(candidate.completed_at).toLocaleString('pt-BR')}
                  </small>
                </div>
                <label className={labelClassName}>
                  Justificativa da aprovação
                  <Input
                    className={fieldClassName}
                    value={approvalReasons[candidate.invoice_id] || ''}
                    onChange={(event) =>
                      setApprovalReasons((current) => ({
                        ...current,
                        [candidate.invoice_id]: event.target.value,
                      }))
                    }
                    required
                  />
                </label>
                <Button
                  className={`${primaryButtonClassName} max-[700px]:col-span-1`}
                  disabled={busy}
                >
                  Aprovar e enfileirar Confirmação
                </Button>
              </form>
            ))
          )}
        </section>
      )}

      <section className={formClassName} aria-labelledby="sefaz-history-title">
        <h3
          id="sefaz-history-title"
          className="col-span-full my-1 text-base text-[#172640] max-[700px]:col-span-1"
        >
          Histórico administrativo e fiscal
        </h3>
        <div className="col-span-full grid min-w-0 gap-2">
          {[...history.administrative, ...history.connection_tests, ...history.manifestations]
            .sort(
              (left, right) =>
                new Date(right.created_at || right.performed_at || right.updated_at || 0) -
                new Date(left.created_at || left.performed_at || left.updated_at || 0),
            )
            .slice(0, 12)
            .map((entry, index) => {
              const date = entry.created_at || entry.performed_at || entry.updated_at;
              const label =
                entry.event_type === 'science'
                  ? 'Ciência da Emissão'
                  : entry.event_type === 'confirmation'
                    ? 'Confirmação da Operação'
                    : entry.action || `Teste SEFAZ · ${entry.environment || ''}`;
              return (
                <article
                  key={`${label}-${date}-${index}`}
                  className="grid min-w-0 grid-cols-[minmax(160px,1fr)_auto] gap-x-3 gap-y-1 rounded-[9px] border border-[#eaecf0] p-[10px] max-[700px]:grid-cols-1"
                >
                  <strong>{label}</strong>
                  <span>{entry.status || entry.action}</span>
                  {entry.access_key && (
                    <small className="col-span-full break-words text-[13px] text-[#667085]">
                      Chave {entry.access_key}
                    </small>
                  )}
                  {(entry.protocol || entry.result_code) && (
                    <small className="col-span-full break-words text-[13px] text-[#667085]">
                      Protocolo {entry.protocol || '—'} · código {entry.result_code || '—'}
                    </small>
                  )}
                  {(entry.error || entry.reason) && (
                    <small className="col-span-full break-words text-[13px] text-[#667085]">
                      {entry.error || entry.reason}
                    </small>
                  )}
                  {date && (
                    <time className="col-start-2 row-start-1 text-right text-xs text-[#667085] max-[700px]:col-start-1 max-[700px]:row-auto max-[700px]:text-left">
                      {new Date(date).toLocaleString('pt-BR')}
                    </time>
                  )}
                </article>
              );
            })}
          {!history.administrative.length &&
            !history.connection_tests.length &&
            !history.manifestations.length && (
              <p className="col-span-full">Nenhuma operação registrada ainda.</p>
            )}
        </div>
      </section>
    </section>
  );
}
