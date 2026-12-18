import { Button } from '@/components/ui/button.jsx';
import { Input } from '@/components/ui/input.jsx';
import { SelectField } from '@/components/ui/select-field.jsx';
import { Textarea } from '@/components/ui/textarea.jsx';
import WorkspacePageHeader from '@/components/WorkspacePageHeader.jsx';
import CompanyPicker from '@/features/companies/components/CompanyPicker.jsx';
import Sidebar from '@/features/navigation/Sidebar.jsx';
import { SCREEN } from '@/features/navigation/screens.js';
import { useSidebarNavigation } from '@/features/navigation/use-sidebar-navigation.js';
import { useConfirm } from '@/components/ui/confirm-provider.jsx';
import { ROLE } from '@/shared/auth/roles.js';
import { Plus } from 'lucide-react';
import React, { useEffect, useRef, useState } from 'react';
import { useSellerRequests } from '../hooks/use-seller-requests.js';
import SellerItemFields from './SellerItemFields.jsx';
import SellerRequestHistory from './SellerRequestHistory.jsx';
import { formatSellerMoney } from '../domain/sellerSubmissions.js';

export default function SellerRequests({ api, company, companies = [], onCompanyChange, userId }) {
  const model = useSellerRequests(api, company.company_id, userId);
  const confirm = useConfirm();
  const { role, screen, navigateTo } = useSidebarNavigation();
  const history = screen === SCREEN.SELLER_REQUESTS;
  const [bulkSupplier, setBulkSupplier] = useState('');
  const [focusKey, setFocusKey] = useState(null);
  const descriptionRef = useRef(null);
  const bulkId = model.suppliers.some((supplier) => supplier.id === bulkSupplier)
    ? bulkSupplier
    : '';
  const selectedCount = model.items.filter((item) => model.selected.has(item.key)).length;
  const total = model.items.reduce((sum, item) => {
    const amount = Number(item.quantity) * Number(String(item.unitPrice).replace(',', '.'));
    return sum + (Number.isFinite(amount) ? amount : 0);
  }, 0);
  useEffect(() => {
    const field = descriptionRef.current?.querySelector('input');
    if (!focusKey || !field) return;
    field.focus({ preventScroll: true });
    field.scrollIntoView({
      block: 'nearest',
      behavior: window.matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth',
    });
    setFocusKey(null);
  }, [focusKey]);
  return (
    <div className="grid min-h-screen grid-cols-[max-content_minmax(0,1fr)] bg-[#f2f5fa] text-sm text-[#172640] max-[700px]:block">
      <Sidebar />
      <main className="mx-auto grid w-full max-w-7xl min-w-0 content-start gap-5 px-9 py-8 max-[640px]:px-4 max-[640px]:py-5">
        <WorkspacePageHeader
          module="VENDAS"
          title={history ? 'Histórico de solicitações' : 'Nova solicitação'}
          description="Cadastre produtos por cliente e acompanhe o andamento em Compras."
          className="mb-0!"
        >
          <div className="min-w-0 [overflow-wrap:anywhere]">
            <strong className="block">{model.sellerName || 'Vendedor'}</strong>
            <span className="text-xs text-[#586e8d]">Import Laser</span>
          </div>
        </WorkspacePageHeader>
        {companies.length > 1 && (
          <CompanyPicker company={company} companies={companies} onSelect={onCompanyChange} />
        )}
        {model.feedback && (
          <p role="status" className="rounded-lg bg-emerald-50 px-4 py-3 text-emerald-900">
            {model.feedback}
          </p>
        )}
        {model.error && (
          <p role="alert" className="rounded-lg bg-red-50 px-4 py-3 text-red-900">
            {model.error}
          </p>
        )}
        {!history && (
          <section className="min-w-0 rounded-[14px] border border-[#e1e8f2] bg-white p-6 max-[640px]:p-4">
            <h2 className="mb-4 text-base font-semibold">
              {model.editing ? 'Editar solicitação' : 'Nova solicitação'}
            </h2>
            <form className="grid gap-4" onSubmit={model.create} aria-busy={model.busy}>
              <fieldset
                disabled={model.busy || model.loading || !model.loaded}
                className="grid min-w-0 gap-4"
              >
                <label className="grid gap-2 font-medium text-[#435b7c]">
                  Cliente
                  <Input
                    required
                    className="h-11 rounded-lg border-[#d6deeb]"
                    value={model.customerName}
                    readOnly={Boolean(model.editing && !model.legacy)}
                    onChange={(event) => model.setCustomerName(event.target.value)}
                  />
                </label>
                {!model.legacy && (
                  <details className="rounded-lg bg-[#f4f7fb] p-3">
                    <summary className="cursor-pointer font-semibold">Entrada rápida</summary>
                    <div className="mt-2 grid gap-2">
                      <label htmlFor="seller-quick-entry" className="font-semibold">
                        Linhas de produtos
                      </label>
                      <Textarea
                        id="seller-quick-entry"
                        rows={3}
                        value={model.paste}
                        onChange={(event) => model.setPaste(event.target.value)}
                        placeholder="5 toner 435 R$25,30"
                      />
                      {model.pasteError && (
                        <p role="alert" className="text-red-800">
                          {model.pasteError}
                        </p>
                      )}
                      <Button
                        type="button"
                        variant="outline"
                        className="justify-self-start"
                        onClick={model.addItems}
                      >
                        Interpretar linhas
                      </Button>
                    </div>
                  </details>
                )}
                {!model.legacy && (
                  <details className="rounded-lg border border-[#dce5f2] p-3">
                    <summary className="cursor-pointer font-semibold">Importação legada</summary>
                    <div className="mt-2 grid gap-2">
                      <label htmlFor="seller-legacy-entry">
                        Mensagem do WhatsApp de um cliente
                      </label>
                      <Textarea
                        id="seller-legacy-entry"
                        rows={4}
                        value={model.legacyPaste}
                        onChange={(event) => model.setLegacyPaste(event.target.value)}
                      />
                      {model.legacyError && (
                        <p role="alert" className="text-red-800">
                          {model.legacyError}
                        </p>
                      )}
                      <Button
                        type="button"
                        variant="outline"
                        className="justify-self-start"
                        disabled={!model.legacyPaste.trim()}
                        onClick={model.importLegacy}
                      >
                        Importar para a solicitação
                      </Button>
                    </div>
                  </details>
                )}
                {!model.legacy && model.items.length > 1 && (
                  <div className="flex flex-wrap items-end gap-2 rounded-lg bg-[#f4f7fb] p-3">
                    <label className="grid min-w-0 flex-1 basis-48 gap-1">
                      Fornecedor sugerido em massa
                      <SelectField
                        value={bulkId}
                        onChange={(event) => setBulkSupplier(event.target.value)}
                      >
                        <option value="">Selecione um fornecedor ativo</option>
                        {model.suppliers.map((supplier) => (
                          <option key={supplier.id} value={supplier.id}>
                            {supplier.trade_name || supplier.legal_name}
                          </option>
                        ))}
                      </SelectField>
                    </label>
                    <Button
                      type="button"
                      variant="outline"
                      disabled={!bulkId || !selectedCount}
                      onClick={() => model.applySupplier(bulkId, false)}
                    >
                      Aplicar aos selecionados ({selectedCount})
                    </Button>
                    <Button
                      type="button"
                      variant="outline"
                      disabled={!bulkId}
                      onClick={() => model.applySupplier(bulkId, true)}
                    >
                      Aplicar a todos
                    </Button>
                  </div>
                )}
                {model.items.map((item, index) => (
                  <SellerItemFields
                    key={item.key}
                    item={item}
                    index={index}
                    suppliers={model.suppliers}
                    legacy={model.legacy}
                    selected={model.selected.has(item.key)}
                    onSelect={
                      !model.legacy && model.items.length > 1
                        ? () => model.toggleSelection(item.key)
                        : undefined
                    }
                    descriptionRef={focusKey === item.key ? descriptionRef : undefined}
                    onChange={(changes) => model.updateItem(item.key, changes)}
                    onRemove={model.legacy ? undefined : () => model.removeItem(item)}
                  />
                ))}
                <div className="flex flex-wrap gap-2 max-[480px]:[&>button]:w-full">
                  {!model.legacy && (
                    <Button
                      type="button"
                      variant="outline"
                      onClick={() => setFocusKey(model.appendItem())}
                    >
                      <Plus aria-hidden="true" /> Adicionar produto
                    </Button>
                  )}
                  {!model.legacy && (
                    <p className="flex w-full flex-wrap gap-x-4 text-sm text-[#435b7c]">
                      <span>
                        {model.items.length} {model.items.length === 1 ? 'produto' : 'produtos'}
                      </span>
                      <strong>Total estimado: {formatSellerMoney(total)}</strong>
                    </p>
                  )}
                  <Button type="submit">
                    {model.busy
                      ? 'Aguarde…'
                      : model.editing
                        ? 'Salvar alterações'
                        : 'Cadastrar solicitação'}
                  </Button>
                  {model.editing && (
                    <Button type="button" variant="outline" onClick={model.resetForm}>
                      Cancelar edição
                    </Button>
                  )}
                </div>
              </fieldset>
            </form>
          </section>
        )}
        {history && (
          <SellerRequestHistory
            requests={model.requests}
            loaded={model.loaded}
            loading={model.loading}
            busy={model.busy}
            onEdit={async (group) => {
              if (await navigateTo(SCREEN.SELLER_NEW_REQUEST)) model.edit(group);
            }}
            onCancel={model.cancel}
            onCancelGroup={
              role === ROLE.ADMINISTRATOR
                ? async (group) => {
                    if (
                      await confirm(
                        'Cancelar todos os produtos ativos da solicitação de ' +
                          group.customer +
                          '?',
                      )
                    )
                      await model.cancelGroup(group.id);
                  }
                : undefined
            }
          />
        )}
      </main>
    </div>
  );
}
