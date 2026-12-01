import { Button } from '@/components/ui/button.jsx';
import { Input } from '@/components/ui/input.jsx';
import { SelectField } from '@/components/ui/select-field.jsx';
import { Disclosure } from '@/components/ui/disclosure.jsx';
import React from 'react';
import { ChevronDown, Download, Plus } from 'lucide-react';
import { Badge, Stat, noteLabel } from '../../shared/reports/ReceivingReports.jsx';
import { checkedQuantity, number, previewDistribution } from '../../../domain/receivingWorkflow.js';
import Distribution from './Distribution.jsx';
import ReceivingPageHeader from '../../../layout/ReceivingPageHeader.jsx';

export default function Inspection({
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
  companySelector,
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
      <ReceivingPageHeader
        title="Conferência de NF-e"
        description="Conferência física, cruzamento com solicitações e distribuição por prioridade."
        companySelector={companySelector}
      >
        <Button className="rx-primary" onClick={fresh} disabled={busy}>
          <Plus size={16} /> Nova conferência
        </Button>
      </ReceivingPageHeader>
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
