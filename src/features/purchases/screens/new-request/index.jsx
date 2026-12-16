import { Disclosure } from '@/components/ui/disclosure.jsx';
import { Button } from '@/components/ui/button.jsx';
import { Input } from '@/components/ui/input.jsx';
import { Textarea } from '@/components/ui/textarea.jsx';
import { SelectField } from '@/components/ui/select-field.jsx';
import { prepareStatus, statusForQuantity } from '@/features/purchases/domain/purchases.js';
import WhatsAppImport from '@/features/purchases/components/WhatsAppImport.jsx';
import PurchaseLayout from '../../layout/PurchaseLayout.jsx';
import { usePurchases } from '../../workspace/PurchasesProvider.jsx';
import { currency } from '../../utils/format.js';
import React from 'react';

export default function NewRequestScreen() {
  const {
    editing,
    suppliers,
    db,
    persistRules,
    persistImport,
    form,
    setForm,
    individualPurchaseLocked,
    save,
    setTab,
  } = usePurchases();
  return (
    <PurchaseLayout title="Nova solicitação">
      <>
        <Disclosure className="panel manualEntry" key={editing || 'manual'} open>
          <summary>
            <span className="disclosureTitle">
              <strong>{editing ? 'Editar solicitação' : 'Cadastrar manualmente'}</strong>
              <span>
                {editing
                  ? 'Atualize os dados da solicitação.'
                  : 'Preencha os dados para registrar uma nova solicitação.'}
              </span>
            </span>
            <span className="disclosureChevron" aria-hidden="true" />
          </summary>
          <div className="formPanel">
            <p className="muted">
              Registre a solicitação. Quando a compra acontecer, informe quantidade, fornecedor e
              custo.
            </p>
            <form onSubmit={save}>
              {individualPurchaseLocked && (
                <p className="muted">
                  Esta solicitação possui várias compras. Quantidade comprada, custo médio e última
                  data são calculados. Para corrigir uma parcela, use Editar em Relatórios →
                  Histórico de compras.
                </p>
              )}
              <div className="formGrid">
                <label>
                  Status
                  <SelectField
                    aria-label="Status da solicitação"
                    className="mt-2"
                    value={form.status}
                    onChange={(e) => setForm(prepareStatus(form, e.target.value))}
                  >
                    <option value="Pendente">Pendente</option>
                    <option value="Comprado">Comprado</option>
                    {form.status === 'Parcial' && (
                      <option value="Parcial" disabled>
                        Parcial (automático)
                      </option>
                    )}
                    <option value="Cancelado">Cancelado</option>
                  </SelectField>
                </label>
                <div className="statusHint">
                  <strong>{statusForQuantity(form)}</strong>
                  <p>
                    O status será salvo ao confirmar. Quantidade comprada menor que a solicitada
                    gera Parcial. Pendente zera a quantidade comprada; Cancelado não conta como
                    gasto.
                  </p>
                </div>
                <label>
                  Vendedor *
                  <SelectField
                    required
                    className="mt-2"
                    value={form.seller}
                    onChange={(e) => setForm({ ...form, seller: e.target.value })}
                  >
                    <option value="">Selecione</option>
                    {editing && form.seller && !db.sellers.includes(form.seller) && (
                      <option value={form.seller}>{form.seller} (excluído do cadastro)</option>
                    )}
                    {db.sellers.map((x) => (
                      <option key={x}>{x}</option>
                    ))}
                  </SelectField>
                </label>
                <label>
                  Cliente *
                  <Input
                    required
                    value={form.client}
                    onChange={(e) => setForm({ ...form, client: e.target.value })}
                    placeholder="Nome livre do cliente"
                  />
                </label>
                <label>
                  Produto / SKU *
                  <Input
                    required
                    value={form.sku}
                    onChange={(e) => setForm({ ...form, sku: e.target.value })}
                    placeholder="Ex.: TN-1060"
                  />
                </label>
                <label>
                  Quantidade solicitada *
                  <Input
                    required
                    type="number"
                    min="1"
                    step="1"
                    value={form.quantity}
                    onChange={(e) => {
                      const next = { ...form, quantity: e.target.value };
                      setForm({ ...next, status: statusForQuantity(next) });
                    }}
                  />
                </label>
                <label>
                  Data da solicitação
                  <Input
                    type="date"
                    value={form.date}
                    onChange={(e) => setForm({ ...form, date: e.target.value })}
                  />
                </label>
                <label>
                  Fornecedor
                  <SelectField
                    value={form.supplier}
                    className="mt-2"
                    onChange={(e) => setForm({ ...form, supplier: e.target.value })}
                  >
                    <option value="">Ainda não definido</option>
                    {suppliers.map((x) => (
                      <option key={x}>{x}</option>
                    ))}
                  </SelectField>
                </label>
                <label>
                  Quantidade comprada
                  <Input
                    type="number"
                    min="0"
                    max={form.quantity}
                    step="1"
                    readOnly={individualPurchaseLocked}
                    value={form.purchasedQty}
                    onChange={(e) => {
                      const next = { ...form, purchasedQty: e.target.value };
                      setForm({ ...next, status: statusForQuantity(next) });
                    }}
                    placeholder="0"
                  />
                </label>
                <label>
                  {individualPurchaseLocked ? 'Custo unitário médio (R$)' : 'Custo unitário (R$)'}
                  <Input
                    type="number"
                    min="0"
                    step={individualPurchaseLocked ? 'any' : '0.01'}
                    readOnly={individualPurchaseLocked}
                    value={form.unitCost}
                    onChange={(e) => setForm({ ...form, unitCost: e.target.value })}
                    placeholder="0,00"
                  />
                </label>
                <label>
                  Cotação unitária de referência (R$)
                  <Input
                    type="number"
                    min="0"
                    step="0.01"
                    value={form.referenceUnitPrice ?? ''}
                    onChange={(e) => setForm({ ...form, referenceUnitPrice: e.target.value })}
                  />
                </label>
                <label>
                  Data da compra
                  <Input
                    type="date"
                    readOnly={individualPurchaseLocked}
                    value={form.purchaseDate}
                    onChange={(e) => setForm({ ...form, purchaseDate: e.target.value })}
                  />
                </label>
                <label>
                  Valor total da compra
                  <div className="computed">
                    {currency(Number(form.purchasedQty || 0) * Number(form.unitCost || 0))}
                  </div>
                </label>
              </div>
              <label>
                Observações
                <Textarea
                  rows="3"
                  value={form.notes}
                  onChange={(e) => setForm({ ...form, notes: e.target.value })}
                  placeholder="Detalhes da solicitação, condições ou observações"
                />
              </label>
              <div className="actions text-sm!">
                <Button type="button" className="secondary" onClick={() => setTab('Solicitações')}>
                  Cancelar edição
                </Button>
                <Button className="primary" type="submit">
                  Salvar solicitação
                </Button>
              </div>
            </form>
          </div>
        </Disclosure>
        {!editing && (
          <Disclosure className="panel">
            <summary>Importação legada por WhatsApp</summary>
            <WhatsAppImport
              suppliers={suppliers}
              sellers={db.sellers}
              savedRules={db.whatsappRules}
              onRulesChange={persistRules}
              onSave={persistImport}
            />
          </Disclosure>
        )}
      </>
    </PurchaseLayout>
  );
}
