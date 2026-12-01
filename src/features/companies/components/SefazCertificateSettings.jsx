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

export default function SefazCertificateSettings({ api, company }) {
  const { status, busy, error, feedback, upload, testConnection, saveAutomation } =
    useSefazCertificate({ api, companyId: company?.company_id });
  const [password, setPassword] = useState('');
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
    <section className="rx-card sefaz-settings" aria-labelledby="sefaz-certificate-title">
      <header>
        <div>
          <span className="rx-eyebrow">CONFIGURAÇÕES / INTEGRAÇÕES / SEFAZ</span>
          <h2 id="sefaz-certificate-title">Certificado digital A1</h2>
          <p>
            Certificado da empresa recebedora: {company?.legal_name} · {company?.cnpj}
          </p>
        </div>
        <span className={`sefaz-status sefaz-status-${status?.status || 'loading'}`}>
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
        <dl className="sefaz-certificate-metadata">
          <div>
            <dt>CNPJ titular</dt>
            <dd>{status.cnpj}</dd>
          </div>
          <div>
            <dt>Validade</dt>
            <dd>{new Date(status.expires_at).toLocaleDateString('pt-BR')}</dd>
          </div>
          <div>
            <dt>Identificador</dt>
            <dd>{status.fingerprint.slice(0, 16)}…</dd>
          </div>
          <div>
            <dt>Cadastro</dt>
            <dd>{new Date(status.uploaded_at).toLocaleString('pt-BR')}</dd>
          </div>
        </dl>
      )}
      {expiring && (
        <p className="sefaz-expiry-warning" role="status">
          {days <= 7
            ? 'Alerta de vencimento: 7 dias ou menos.'
            : days <= 15
              ? 'Alerta de vencimento: 15 dias ou menos.'
              : 'Alerta de vencimento: 30 dias ou menos.'}{' '}
          Certificado vence em {days} dia(s). Programe a renovação.
        </p>
      )}

      <form className="sefaz-form" onSubmit={handleUpload}>
        <h3>
          {status?.fingerprint ? 'Substituir / renovar certificado' : 'Cadastrar certificado'}
        </h3>
        <label>
          Arquivo .pfx ou .p12
          <Input
            name="certificate"
            type="file"
            accept=".pfx,.p12,application/x-pkcs12"
            required
            disabled={busy}
          />
        </label>
        <label>
          Senha do certificado
          <Input
            type="password"
            autoComplete="new-password"
            value={password}
            onChange={(event) => setPassword(event.target.value)}
            required
            disabled={busy}
          />
        </label>
        <Button className="rx-primary" disabled={busy || !company}>
          Validar e armazenar
        </Button>
        <small>
          Arquivo e senha são enviados ao backend por conexão segura e não ficam salvos no
          navegador.
        </small>
      </form>

      <form className="sefaz-form" onSubmit={handleConnectionTest}>
        <h3>Testar comunicação com SEFAZ</h3>
        <label>
          Chave autorizada para consulta
          <Input
            inputMode="numeric"
            maxLength={44}
            value={accessKey}
            onChange={(event) => setAccessKey(event.target.value.replace(/\D/g, '').slice(0, 44))}
            required
          />
        </label>
        <label>
          Ambiente
          <SelectField value={environment} onChange={(event) => setEnvironment(event.target.value)}>
            <option value="homologation">Homologação</option>
            <option value="production">Produção</option>
          </SelectField>
        </label>
        <Button
          type="submit"
          className="rx-secondary"
          disabled={busy || status?.status !== 'active' || accessKey.length !== 44}
        >
          Testar mTLS e autenticação
        </Button>
        <small>O teste consulta somente a chave informada. Não envia manifestação fiscal.</small>
      </form>

      <form className="sefaz-form" onSubmit={handleSettings}>
        <h3>Automação fiscal</h3>
        <p className="sefaz-disabled-note">
          Eventos fiscais iniciam desligados. Produção só pode ser habilitada após autorização
          expressa do responsável fiscal.
        </p>
        <label className="sefaz-check">
          <CheckboxField
            type="checkbox"
            checked={settings.consultationEnabled}
            onChange={(event) => update('consultationEnabled', event.target.checked)}
          />{' '}
          Consulta automática de XML da NF-e
        </label>
        <label className="sefaz-check">
          <CheckboxField
            type="checkbox"
            checked={settings.scienceEnabled}
            onChange={(event) => update('scienceEnabled', event.target.checked)}
          />{' '}
          Ciência da Emissão quando necessária
        </label>
        <label className="sefaz-check">
          <CheckboxField
            type="checkbox"
            checked={settings.confirmationEnabled}
            onChange={(event) => update('confirmationEnabled', event.target.checked)}
          />{' '}
          Confirmação após recebimento aprovado
        </label>
        <label className="sefaz-check">
          <CheckboxField
            type="checkbox"
            checked={settings.productionEnabled}
            onChange={(event) => update('productionEnabled', event.target.checked)}
          />{' '}
          Permitir envio de eventos reais em produção
        </label>
        <label>
          Responsável fiscal autorizador
          <Input
            value={settings.fiscalName}
            onChange={(event) => update('fiscalName', event.target.value)}
          />
        </label>
        <label>
          Função do autorizador
          <Input
            value={settings.fiscalRole}
            onChange={(event) => update('fiscalRole', event.target.value)}
          />
        </label>
        <label>
          Justificativa / referência da autorização
          <Textarea
            value={settings.authorizationNote}
            onChange={(event) => update('authorizationNote', event.target.value)}
            rows={2}
          />
        </label>
        <Button className="rx-secondary" disabled={busy}>
          Salvar configuração e trilha de autorização
        </Button>
      </form>

      {settings.confirmationEnabled && settings.productionEnabled && (
        <section
          className="sefaz-form sefaz-confirmation-candidates"
          aria-labelledby="sefaz-confirmation-title"
        >
          <h3 id="sefaz-confirmation-title">Recebimentos aguardando aprovação fiscal</h3>
          <p className="sefaz-disabled-note">
            Quantidades divergentes, sozinhas, não bloqueiam. Pendências configuradas pela política
            fiscal exigem análise antes da confirmação.
          </p>
          {candidateError && <SonnerAlert message={candidateError} />}
          {candidateFeedback && <SonnerAlert message={candidateFeedback} type="success" />}
          {!candidates.length ? (
            <p>Nenhum recebimento elegível agora.</p>
          ) : (
            candidates.map((candidate) => (
              <form
                key={candidate.invoice_id}
                className="sefaz-candidate"
                onSubmit={(event) => approveConfirmation(event, candidate.invoice_id)}
              >
                <div>
                  <strong>NF-e {candidate.invoice_number}</strong>
                  <span>Chave {candidate.access_key}</span>
                  <small>
                    Conferência concluída {new Date(candidate.completed_at).toLocaleString('pt-BR')}
                  </small>
                </div>
                <label>
                  Justificativa da aprovação
                  <Input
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
                <Button className="rx-primary" disabled={busy}>
                  Aprovar e enfileirar Confirmação
                </Button>
              </form>
            ))
          )}
        </section>
      )}

      <section className="sefaz-form" aria-labelledby="sefaz-history-title">
        <h3 id="sefaz-history-title">Histórico administrativo e fiscal</h3>
        <div className="sefaz-history-list">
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
                <article key={`${label}-${date}-${index}`}>
                  <strong>{label}</strong>
                  <span>{entry.status || entry.action}</span>
                  {entry.access_key && <small>Chave {entry.access_key}</small>}
                  {(entry.protocol || entry.result_code) && (
                    <small>
                      Protocolo {entry.protocol || '—'} · código {entry.result_code || '—'}
                    </small>
                  )}
                  {(entry.error || entry.reason) && <small>{entry.error || entry.reason}</small>}
                  {date && <time>{new Date(date).toLocaleString('pt-BR')}</time>}
                </article>
              );
            })}
          {!history.administrative.length &&
            !history.connection_tests.length &&
            !history.manifestations.length && <p>Nenhuma operação registrada ainda.</p>}
        </div>
      </section>
    </section>
  );
}
