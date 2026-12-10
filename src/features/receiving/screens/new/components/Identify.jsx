import { Button } from '@/components/ui/button.jsx';
import { Input } from '@/components/ui/input.jsx';
import React, { useEffect, useRef, useState } from 'react';
import { Barcode, Upload } from 'lucide-react';
import ReceivingPageHeader from '../../../layout/ReceivingPageHeader.jsx';

const cardClassName =
  'min-w-0 rounded-[14px] bg-white p-[22px] px-6 max-[1100px]:p-[18px] max-[640px]:p-[14px]';
const primaryButtonClassName =
  'inline-flex min-h-[42px] font-semibold! min-w-[155px] items-center justify-center gap-[7px] rounded-[9px] border border-[#146fe5] bg-[#146fe5] px-4 py-3 text-[13px] font-semibold leading-[1.2] text-white hover:bg-[#095ecb] max-[640px]:max-w-[140px] max-[640px]:min-h-[37px] max-[640px]:min-w-0 max-[640px]:px-[9px] max-[640px]:py-2 max-[640px]:text-[11px]';
const secondaryButtonClassName =
  'inline-flex min-h-[42px] items-center justify-center gap-[7px] rounded-[9px] border border-transparent bg-white px-4 py-3 text-[13px] font-semibold leading-[1.2] text-[#172640] hover:bg-[#eef3fb]';
const controlClassName =
  'min-h-[42px] min-w-0 max-w-full rounded-[7px] border border-transparent bg-[#eef3fb] px-[11px] py-[10px] text-[13px] text-[#172640] placeholder:text-[#657c9a]';

export default function Identify({
  value,
  setValue,
  lookup,
  lookupSefaz,
  importXml,
  busy,
  missing,
  lookupJob,
  onHistory,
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
      >
        <Button className={`${primaryButtonClassName} print:hidden`} onClick={onHistory}>
          Histórico de notas
        </Button>
      </ReceivingPageHeader>
      <section className={cardClassName}>
        <h2 className="mb-[14px] text-[17px] tracking-[-0.015em] font-semibold">
          Identificação da NF-e
        </h2>
        <p className="m-0 text-[13px] leading-[1.5] text-[#586e8d]">
          Leia o código de barras do DANFE com seu leitor ou digite a chave de 44 dígitos.
        </p>
        <form
          className="mt-[26px]"
          onSubmit={(event) => {
            event.preventDefault();
            lookup();
          }}
        >
          <label className="block text-xs font-semibold text-[#435b7c]" htmlFor="rx-access-key">
            Chave de acesso
          </label>
          <div className="mt-2 flex min-w-0 items-center gap-2 rounded-lg bg-[#eef3fb] px-3 text-[#617c9d]">
            <Barcode className="shrink-0" size={18} />
            <Input
              className="h-[53px] w-full shadow-none! min-w-0 border-0 bg-transparent! py-2.5 pl-0 text-[13px] tracking-[0.02em] text-[#172640] outline-none focus-visible:ring-0"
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
          <div className="mt-[17px] flex flex-wrap gap-2.5">
            <Button className={`${primaryButtonClassName} print:hidden`} disabled={busy}>
              {busy ? 'Aguarde…' : 'Consultar NF-e'}
            </Button>
            <Button
              type="button"
              className={`${secondaryButtonClassName} print:hidden`}
              disabled={busy}
              aria-expanded={showUpload}
              onClick={() => setShowUpload(!showUpload)}
            >
              Importar XML
            </Button>
            {missing && (
              <Button
                type="button"
                className={secondaryButtonClassName}
                disabled={busy || Boolean(lookupJob?.job_id && lookupJob.status !== 'failed')}
                onClick={lookupSefaz}
              >
                Consultar SEFAZ (A1)
              </Button>
            )}
          </div>
        </form>
        <div
          className="mt-[18px] rounded-lg bg-[#e7effe] px-4 py-[13px] text-[13px] text-[#234f90]"
          role="status"
        >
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
                    ? busy
                      ? 'Obtendo XML da NF-e.'
                      : 'Use o XML manual ou consulte a SEFAZ se houver certificado ativo e autorização.'
                    : 'A consulta procura a nota na base da empresa e, se necessário, busca o XML no MeuDanfe.'}
        </div>
        {lookupJob?.job_id && (
          <div
            className="mt-[18px] rounded-lg bg-[#e7effe] px-4 py-[13px] text-[13px] text-[#234f90]"
            role="status"
            aria-live="polite"
          >
            Protocolo local {lookupJob.job_id.slice(0, 8)} · Tentativa {lookupJob.attempts || 0}/
            {lookupJob.max_attempts || 6}
            {lookupJob.next_attempt_at &&
              ` · Próxima tentativa ${new Date(lookupJob.next_attempt_at).toLocaleTimeString('pt-BR')}`}
          </div>
        )}
        {showUpload && (
          <form
            className="mt-[26px] flex flex-wrap items-end gap-3"
            onSubmit={(event) => {
              event.preventDefault();
              importXml(new FormData(event.currentTarget).get('file'));
            }}
          >
            <label className="block min-w-[min(260px,100%)] flex-1 text-xs font-semibold text-[#435b7c]">
              Arquivo XML
              <Input
                className={`${controlClassName} mt-1 file:mr-2 file:rounded-md file:border-0 file:bg-[#e7effe] file:px-3 file:py-2 file:text-xs file:font-semibold file:text-[#34445b]`}
                ref={fileInput}
                type="file"
                name="file"
                accept=".xml,text/xml,application/xml"
                required
                disabled={busy}
              />
            </label>
            <Button className={primaryButtonClassName} disabled={busy}>
              <Upload size={15} /> Carregar XML
            </Button>
          </form>
        )}
      </section>
      <section className={`${cardClassName} mt-5 min-h-[162px]`}>
        <h2 className="mb-[14px] text-[17px] tracking-[-0.015em] font-semibold">Como funciona</h2>
        <ol className="my-[18px] grid list-none grid-cols-3 gap-5 p-0 pb-1 max-[640px]:grid-cols-1">
          <li className="flex items-start gap-[9px]">
            <span className="grid size-[35px] shrink-0 place-items-center rounded-[9px] bg-[#e7effe] font-bold text-[#075fcf]">
              01
            </span>
            <div>
              <strong className="text-[13px]">Bipe a chave</strong>
              <p className="mt-1 text-xs leading-[1.45] text-[#586e8d]">
                Localize a nota na base ou importe seu XML.
              </p>
            </div>
          </li>
          <li className="flex items-start gap-[9px]">
            <span className="grid size-[35px] shrink-0 place-items-center rounded-[9px] bg-[#e7effe] font-bold text-[#075fcf]">
              02
            </span>
            <div>
              <strong className="text-[13px]">Confirme as quantidades</strong>
              <p className="mt-1 text-xs leading-[1.45] text-[#586e8d]">
                Informe a quantidade física de cada produto recebido.
              </p>
            </div>
          </li>
          <li className="flex items-start gap-[9px]">
            <span className="grid size-[35px] shrink-0 place-items-center rounded-[9px] bg-[#e7effe] font-bold text-[#075fcf]">
              03
            </span>
            <div>
              <strong className="text-[13px]">Veja os destinos</strong>
              <p className="mt-1 text-xs leading-[1.45] text-[#586e8d]">
                A distribuição segue a prioridade das solicitações.
              </p>
            </div>
          </li>
        </ol>
      </section>
    </>
  );
}
