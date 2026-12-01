import { Button } from '@/components/ui/button.jsx';
import { Input } from '@/components/ui/input.jsx';
import React, { useEffect, useRef, useState } from 'react';
import { Barcode, Upload } from 'lucide-react';
import ReceivingPageHeader from '../../../layout/ReceivingPageHeader.jsx';

export default function Identify({
  value,
  setValue,
  lookup,
  importXml,
  busy,
  missing,
  lookupJob,
  onHistory,
  companySelector,
}) {
  const [showUpload, setShowUpload] = useState(false);
  const keyInput = useRef(null);
  const fileInput = useRef(null);
  useEffect(() => {
    if (!busy && !showUpload && !missing) keyInput.current?.focus();
  }, [busy]);
  useEffect(() => {
    if (missing) setShowUpload(true);
  }, [missing]);
  useEffect(() => {
    if (showUpload && !busy) fileInput.current?.focus();
  }, [showUpload, busy]);

  return (
    <>
      <ReceivingPageHeader
        title="Nova conferência"
        description="Leia a chave de acesso para iniciar o recebimento."
        companySelector={companySelector}
      >
        <Button className="rx-primary" onClick={onHistory}>
          Histórico de notas
        </Button>
      </ReceivingPageHeader>
      <section className="rx-card rx-identify">
        <h2>Identificação da NF-e</h2>
        <p>Leia o código de barras do DANFE com seu leitor ou digite a chave de 44 dígitos.</p>
        <form
          onSubmit={(event) => {
            event.preventDefault();
            lookup();
          }}
        >
          <label htmlFor="rx-access-key">Chave de acesso</label>
          <div className="rx-input-icon rx-key-input">
            <Barcode size={18} />
            <Input
              id="rx-access-key"
              ref={keyInput}
              value={value}
              onChange={(event) => setValue(event.target.value)}
              inputMode="numeric"
              autoComplete="off"
              spellCheck={false}
              disabled={busy}
              placeholder="Escaneie a chave da nota fiscal (44 dígitos)"
            />
          </div>
          <div className="rx-actions">
            <Button className="rx-primary" disabled={busy}>
              {busy ? 'Aguarde…' : 'Consultar NF-e'}
            </Button>
            <Button
              type="button"
              className="rx-secondary"
              disabled={busy}
              aria-expanded={showUpload}
              onClick={() => setShowUpload(!showUpload)}
            >
              Importar XML
            </Button>
          </div>
        </form>
        <div className="rx-notice" role="status">
          {lookupJob?.status === 'processing'
            ? 'Consulta SEFAZ em andamento. Acompanhe o status abaixo ou importe XML manualmente.'
            : lookupJob?.status === 'retry_wait'
              ? 'XML ainda indisponível. Nova tentativa será feita conforme o intervalo permitido pela SEFAZ.'
              : lookupJob?.status === 'summary_waiting_manifest'
                ? lookupJob.next_attempt_at
                  ? 'Ciência registrada. A SEFAZ ainda está liberando o XML completo; novas consultas ocorrerão automaticamente.'
                  : 'SEFAZ retornou somente o resumo. Ciência automática está desabilitada ou exige avaliação fiscal; o XML manual continua disponível.'
                : lookupJob?.status === 'failed'
                  ? `Consulta automática não concluída: ${lookupJob.error || 'falha na SEFAZ'}. Importe o XML manualmente.`
                  : missing
                    ? 'Chave não encontrada na base. Consulta automática foi iniciada; XML manual continua disponível.'
                    : 'A consulta busca notas já cadastradas. Para uma nota nova, importe o XML da NF-e.'}
        </div>
        {lookupJob?.job_id && (
          <div className="rx-notice" role="status" aria-live="polite">
            Protocolo local {lookupJob.job_id.slice(0, 8)} · Tentativa {lookupJob.attempts || 0}/
            {lookupJob.max_attempts || 6}
            {lookupJob.next_attempt_at &&
              ` · Próxima tentativa ${new Date(lookupJob.next_attempt_at).toLocaleTimeString('pt-BR')}`}
          </div>
        )}
        {showUpload && (
          <form
            className="rx-upload"
            onSubmit={(event) => {
              event.preventDefault();
              importXml(new FormData(event.currentTarget).get('file'));
            }}
          >
            <label>
              Arquivo XML
              <Input
                ref={fileInput}
                type="file"
                name="file"
                accept=".xml,text/xml,application/xml"
                required
                disabled={busy}
              />
            </label>
            <Button className="rx-primary" disabled={busy}>
              <Upload size={15} /> Carregar XML
            </Button>
          </form>
        )}
      </section>
      <section className="rx-card rx-guide">
        <h2>Como funciona</h2>
        <ol>
          <li>
            <span>01</span>
            <div>
              <strong>Bipe a chave</strong>
              <p>Localize a nota na base ou importe seu XML.</p>
            </div>
          </li>
          <li>
            <span>02</span>
            <div>
              <strong>Confirme as quantidades</strong>
              <p>Informe a quantidade física de cada produto recebido.</p>
            </div>
          </li>
          <li>
            <span>03</span>
            <div>
              <strong>Veja os destinos</strong>
              <p>A distribuição segue a prioridade das solicitações.</p>
            </div>
          </li>
        </ol>
      </section>
    </>
  );
}
