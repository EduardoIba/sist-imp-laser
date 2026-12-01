import { Button } from '@/components/ui/button.jsx';
import { Input } from '@/components/ui/input.jsx';
import { SelectField } from '@/components/ui/select-field.jsx';
import { Disclosure } from '@/components/ui/disclosure.jsx';
import { SonnerAlert } from '@/components/ui/sonner-alert.jsx';
import React, { useEffect, useRef, useState } from 'react';
import {
  Barcode,
  ChevronDown,
  Download,
  Plus,
  Upload,
} from 'lucide-react';
import { Catalog } from './ReceivingShared.jsx';
import ReceivingReports, {
  Badge,
  batchLabel,
  NoteTable,
  noteLabel,
  Stat,
} from './ReceivingReports.jsx';
import Sidebar, { sidebarOptions } from '../../navigation/Sidebar.jsx';
import { checkedQuantity, number, previewDistribution } from '../domain/receivingWorkflow.js';
import './receiving.css';
import { useReceivingWorkflow } from '../hooks/use-receiving-workflow.js';

export { Occurrences } from './ReceivingShared.jsx';

function Header({ title, description, children }) {
  return (
    <header className="rx-header">
      <div>
        <span className="rx-eyebrow">IMPORT LASER / CONFERÊNCIA</span>
        <h1>{title}</h1>
        <p>{description}</p>
      </div>
      {children}
    </header>
  );
}

function Identify({ value, setValue, lookup, importXml, busy, missing, lookupJob, onHistory }) {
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
      <Header
        title="Nova conferência"
        description="Leia a chave de acesso para iniciar o recebimento."
      >
        <Button className="rx-primary" onClick={onHistory}>
          Histórico de notas
        </Button>
      </Header>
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

function Distribution({ rows, completed }) {
  const [view, setView] = useState('product');
  const field = view === 'product' ? 'product_name' : 'customer_name';
  const other = view === 'product' ? 'customer_name' : 'product_name';
  const groups = new Map();
  for (const row of rows) {
    const name = row[field];
    if (!groups.has(name)) groups.set(name, []);
    groups.get(name).push(row);
  }
  return (
    <section className="rx-card rx-distribution">
      <h2>{completed ? 'Distribuição registrada' : 'Distribuição sugerida'}</h2>
      <div className="rx-segments" role="group" aria-label="Visualização da distribuição">
        <Button type="button" aria-pressed={view === 'product'} onClick={() => setView('product')}>
          Por produto
        </Button>
        <Button
          type="button"
          aria-pressed={view === 'customer'}
          onClick={() => setView('customer')}
        >
          Por cliente
        </Button>
      </div>
      {!groups.size && (
        <p className="rx-empty">
          {completed
            ? 'Nenhuma alocação registrada.'
            : 'Informe as quantidades físicas para ver as alocações previstas.'}
        </p>
      )}
      {[...groups].map(([name, group]) => (
        <div className="rx-distribution-group" key={name}>
          <h3>{name}</h3>
          <ol>
            {group.map((row, index) => (
              <li key={row.purchase_request_id + ':' + index}>
                <span>{index + 1}</span>
                <span>
                  {row.batch_sequence ? batchLabel(row.batch_sequence) + ' · ' : ''}
                  {row[other]}
                </span>
                <strong>{number.format(row.allocated_quantity)}</strong>
              </li>
            ))}
          </ol>
        </div>
      ))}
      <p className="rx-caption">
        {completed
          ? 'Quantidades gravadas na finalização.'
          : 'Prévia por lote mais antigo e ordem original. Os saldos são recalculados ao finalizar.'}
      </p>
    </section>
  );
}

function Inspection({
  note,
  items,
  products,
  pending,
  rows,
  alerts,
  busy,
  change,
  save,
  download,
  fresh,
  userId,
}) {
  const completed = note.status === 'received' || note.inspection?.status === 'completed';
  const locked =
    !completed &&
    note.inspection?.inspector_id &&
    userId &&
    note.inspection.inspector_id !== userId &&
    !note.canOverride;
  const readOnly = completed || locked;
  const suggested = completed
    ? rows
    : previewDistribution(items, pending, products, note.supplier_id);
  const definitions = new Map(products.map((product) => [product.id, product]));
  const mismatch = (item) => {
    const product = definitions.get(item.productId);
    return (
      !item.productId ||
      item.productId !== item.product_id ||
      (product &&
        (Number(product.package_quantity ?? 1) !== 1 ||
          product.unit.trim().toUpperCase() !== item.unit.trim().toUpperCase())) ||
      (checkedQuantity(item.received) && Number(item.received) !== Number(item.invoiced_quantity))
    );
  };
  const issues = items.filter(mismatch);
  const invoiceAlerts = alerts.filter((row) => row.invoice_id === note.id);
  const label = (item, prefix) => prefix + ' — ' + item.description;
  return (
    <>
      <Header
        title="Conferência de NF-e"
        description="Conferência física, cruzamento com solicitações e distribuição por prioridade."
      >
        <Button className="rx-primary" onClick={fresh} disabled={busy}>
          <Plus size={16} /> Nova conferência
        </Button>
      </Header>
      <section className="rx-card rx-note-summary">
        <div>
          <span>Fornecedor</span>
          <strong>{note.supplierName}</strong>
        </div>
        <div>
          <span>Nota fiscal</span>
          <strong>{noteLabel(note)}</strong>
        </div>
        <div>
          <span>Chave de acesso</span>
          <code>{note.access_key}</code>
        </div>
        <div className="rx-summary-status">
          <Badge tone="success">{completed ? 'Finalizada' : 'XML carregado'}</Badge>
          <Button className="rx-text-button" onClick={download} disabled={busy}>
            <Download size={14} /> Baixar XML
          </Button>
        </div>
      </section>
      {locked && (
        <div className="rx-notice">
          Esta conferência está atribuída a outro usuário. A visualização está disponível.
        </div>
      )}
      <div className="rx-stats">
        <Stat label="Itens na NF-e" value={items.length} />
        <Stat
          label="Unidades recebidas"
          value={number.format(
            items.reduce((total, item) => total + (Number(item.received) || 0), 0),
          )}
        />
        <Stat label="Divergências" value={completed ? invoiceAlerts.length : issues.length} />
        <Stat
          label={completed ? 'Solicitações atendidas' : 'Pendências na prévia'}
          value={new Set(suggested.map((row) => row.purchase_request_id)).size}
        />
      </div>
      <form
        onSubmit={(event) => {
          event.preventDefault();
          save(event.nativeEvent.submitter?.value === 'finalize');
        }}
        noValidate
      >
        <div className="rx-inspection-grid">
          <section className="rx-card rx-products">
            <h2>Produtos da NF-e</h2>
            <div className="rx-product-head">
              <span>Produto</span>
              <span>NF-e</span>
              <span>Conferido</span>
              <span>Status</span>
            </div>
            {items.map((item) => {
              const known = checkedQuantity(item.received);
              const difference = known
                ? Math.round((Number(item.received) - Number(item.invoiced_quantity)) * 10000) /
                  10000
                : 0;
              return (
                <article className="rx-product-row" key={item.id}>
                  <div className="rx-product-data">
                    <div>
                      <strong>{item.description}</strong>
                      <small>
                        Código fiscal: {item.supplier_product_code} · {item.unit}
                      </small>
                    </div>
                    <strong className="rx-invoiced">{number.format(item.invoiced_quantity)}</strong>
                    <Input
                      aria-label={label(item, 'Quantidade conferida')}
                      type="number"
                      min="0"
                      step="0.0001"
                      inputMode="decimal"
                      value={item.received}
                      placeholder="—"
                      disabled={busy}
                      readOnly={readOnly}
                      onChange={(event) => change(item.id, 'received', event.target.value)}
                    />
                    <Badge
                      tone={
                        !known
                          ? 'neutral'
                          : difference
                            ? 'danger'
                            : mismatch(item)
                              ? 'warning'
                              : 'success'
                      }
                    >
                      {!known
                        ? 'Pendente'
                        : difference
                          ? (difference > 0 ? '+' : '') + number.format(difference)
                          : mismatch(item)
                            ? 'Revisar'
                            : 'OK'}
                    </Badge>
                  </div>
                  <Disclosure>
                    <summary>
                      <ChevronDown size={13} /> Produto e observações
                    </summary>
                    <div className="rx-product-details">
                      <label>
                        Produto vinculado
                        <SelectField
                          value={item.productId}
                          disabled={readOnly || busy}
                          onChange={(event) => change(item.id, 'productId', event.target.value)}
                        >
                          <option value="">Não identificado</option>
                          {item.productId && !definitions.has(item.productId) && (
                            <option value={item.productId}>Produto inativo</option>
                          )}
                          {products.map((product) => (
                            <option key={product.id} value={product.id}>
                              {product.name} · {product.unit}
                            </option>
                          ))}
                        </SelectField>
                      </label>
                      {item.productId && item.productId !== item.product_id && (
                        <label>
                          Decisão da substituição
                          <SelectField
                            required
                            value={item.substitutionDecision || ''}
                            disabled={readOnly || busy}
                            onChange={(event) =>
                              change(item.id, 'substitutionDecision', event.target.value)
                            }
                          >
                            <option value="">Selecione uma decisão</option>
                            <option value="accepted">Aceitar e incluir na distribuição</option>
                            <option value="pending">Deixar pendente, sem distribuição</option>
                          </SelectField>
                        </label>
                      )}
                      <label>
                        {item.productId && item.productId !== item.product_id
                          ? 'Justificativa da substituição'
                          : 'Observações'}
                        <Input
                          value={item.notes}
                          readOnly={readOnly}
                          disabled={busy}
                          onChange={(event) => change(item.id, 'notes', event.target.value)}
                        />
                      </label>
                    </div>
                  </Disclosure>
                </article>
              );
            })}
            {!items.length && <p className="rx-empty">Esta nota não contém itens para conferir.</p>}
          </section>
          <Distribution rows={suggested} completed={completed} />
        </div>
        {(completed ? invoiceAlerts.length > 0 : issues.length > 0) && (
          <section className="rx-card rx-inspection-alerts" aria-label="Divergências">
            {completed
              ? invoiceAlerts.map((row) => (
                  <div key={row.id}>
                    <Badge tone={row.status === 'resolved' ? 'success' : 'danger'}>
                      {row.status === 'resolved' ? 'Resolvida' : 'Divergência'}
                    </Badge>
                    <span>
                      {row.description}
                      {row.resolution_notes && ' · ' + row.resolution_notes}
                    </span>
                  </div>
                ))
              : issues.map((item) => (
                  <div key={item.id}>
                    <Badge tone="warning">Revisar item</Badge>
                    <span>
                      {item.description} · NF-e: {number.format(item.invoiced_quantity)}
                      {checkedQuantity(item.received)
                        ? ' · Conferido: ' + number.format(item.received)
                        : ''}
                      {!item.productId ? ' · Produto sem vínculo' : ''}
                    </span>
                  </div>
                ))}
          </section>
        )}
        {!readOnly && (
          <div className="rx-actions rx-inspection-actions">
            <Button className="rx-secondary" value="draft" type="submit" disabled={busy}>
              Salvar rascunho
            </Button>
            <Button
              className="rx-primary"
              value="finalize"
              type="submit"
              disabled={busy || !items.length}
            >
              Finalizar conferência
            </Button>
          </div>
        )}
      </form>
    </>
  );
}

export default function Receiving({
  api,
  role,
  userId,
  company,
  onBuyer,
  onSignOut,
  sessionError,
}) {
  const {
    screen,
    data,
    key,
    setKey,
    missing,
    lookupJob,
    setLookupJob,
    setMissing,
    selected,
    items,
    setItems,
    distribution,
    busy,
    loading,
    error,
    feedback,
    dirty,
    setDirty,
    canLeave,
    run,
    loadLists,
    navigate,
    lookup,
    importXml,
    save,
    download,
    resolve,
    openNote,
  } = useReceivingWorkflow({ api, role, company });
  const { notes, products, suppliers, alerts, pending } = data;
  return (
    <div className="rx-app">
      <Sidebar
        items={sidebarOptions('receiving', role)}
        active={screen === 'inspection' ? 'new' : screen}
        onNavigate={(id) => navigate(id)}
        moduleLabel="Módulo de conferência"
        roleLabel={role === 'administrador' ? 'Administrador' : 'Conferente'}
        accessLabel={role === 'administrador' ? 'Acesso Master' : 'Acesso operacional'}
        switchLabel={onBuyer ? 'Compras' : undefined}
        onSwitch={async () => {
          if (await canLeave()) onBuyer();
        }}
        onSignOut={async () => {
          if (await canLeave()) onSignOut();
        }}
        disabled={busy}
      />
      <main className="rx-main" aria-busy={loading || busy}>
        {(error || sessionError) && <SonnerAlert message={error || sessionError} />}
        {feedback && <SonnerAlert message={feedback} type="success" />}
        {loading && (
          <div className="rx-notice" role="status">
            Carregando dados de conferência…
          </div>
        )}
        {screen === 'new' && (
          <Identify
            value={key}
            setValue={(value) => {
              setKey(value);
              setMissing(false);
              setLookupJob(null);
            }}
            lookup={lookup}
            importXml={importXml}
            busy={busy || loading}
            missing={missing}
            lookupJob={lookupJob}
            onHistory={() => navigate('history')}
          />
        )}
        {screen === 'inspection' && selected && (
          <Inspection
            key={selected.id}
            note={selected}
            items={items}
            products={products}
            pending={pending}
            rows={distribution}
            alerts={alerts}
            busy={busy}
            userId={userId}
            fresh={() => navigate('new')}
            save={save}
            download={download}
            change={(id, field, value) => {
              setDirty(true);
              setItems((previous) =>
                previous.map((item) =>
                  item.id === id
                    ? {
                        ...item,
                        [field]: value,
                        ...(field === 'productId' ? { substitutionDecision: '' } : {}),
                      }
                    : item,
                ),
              );
            }}
          />
        )}
        {screen === 'dashboard' && (
          <>
            <Header
              title="Painel de conferência"
              description="Acompanhe notas, recebimentos e pendências do módulo."
            >
              <Button className="rx-primary" onClick={() => navigate('new')}>
                <Plus size={16} /> Nova conferência
              </Button>
            </Header>
            <div className="rx-stats rx-stats-three">
              <Stat
                label="Notas aguardando conferência"
                value={notes.filter((note) => note.status !== 'received').length}
              />
              <Stat
                label="Conferências concluídas"
                value={notes.filter((note) => note.status === 'received').length}
              />
              <Stat
                label="Divergências ativas"
                value={alerts.filter((row) => row.status === 'open').length}
              />
            </div>
            <section className="rx-card">
              <h2>Notas recentes</h2>
              <NoteTable notes={notes.slice(0, 10)} open={openNote} busy={busy} />
            </section>
          </>
        )}
        {['history', 'pending', 'reports'].includes(screen) && (
          <ReceivingReports
            key={screen}
            screen={screen}
            notes={notes}
            pending={pending}
            alerts={alerts}
            suppliers={suppliers}
            open={openNote}
            resolve={resolve}
            busy={busy}
            canResolve={role === 'administrador'}
          />
        )}
        {screen === 'catalog' && role === 'administrador' && (
          <>
            <Header
              title="Cadastro fiscal"
              description="Vincule fornecedores, produtos e equivalências usados na conferência."
            />
            <Catalog
              api={api}
              suppliers={suppliers.filter((row) => row.is_active)}
              products={products}
              run={(action) =>
                run(async () => {
                  await action();
                  await loadLists();
                  setFeedback('Cadastro atualizado.');
                })
              }
              busy={busy}
            />
          </>
        )}
      </main>
    </div>
  );
}
