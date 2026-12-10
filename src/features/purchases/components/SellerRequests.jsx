import { Button } from '@/components/ui/button.jsx';
import { Input } from '@/components/ui/input.jsx';
import { Textarea } from '@/components/ui/textarea.jsx';
import WorkspacePageHeader from '@/components/WorkspacePageHeader.jsx';
import Sidebar from '@/features/navigation/Sidebar.jsx';
import { SCREEN } from '@/features/navigation/screens.js';
import { useSidebarNavigation } from '@/features/navigation/use-sidebar-navigation.js';
import { Plus } from 'lucide-react';
import React from 'react';
import { useSellerRequests } from '../hooks/use-seller-requests.js';
import SellerItemFields from './SellerItemFields.jsx';
import SellerRequestHistory from './SellerRequestHistory.jsx';

export default function SellerRequests({ api, company, userId }) {
  const model = useSellerRequests(api, company.company_id, userId);
  const { screen, navigateTo } = useSidebarNavigation();
  const history = screen === SCREEN.SELLER_REQUESTS;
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
                  <div className="grid gap-2 rounded-lg bg-[#f4f7fb] p-4">
                    <label htmlFor="seller-quick-entry" className="font-semibold">
                      Entrada rápida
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
                )}
                {model.items.map((item, index) => (
                  <SellerItemFields
                    key={item.key}
                    item={item}
                    index={index}
                    suppliers={model.suppliers}
                    legacy={model.legacy}
                    onChange={(changes) => model.updateItem(item.key, changes)}
                    onRemove={model.legacy ? undefined : () => model.removeItem(item)}
                  />
                ))}
                <div className="flex flex-wrap gap-2 max-[480px]:[&>button]:w-full">
                  {!model.legacy && (
                    <Button type="button" variant="outline" onClick={model.appendItem}>
                      <Plus aria-hidden="true" /> Adicionar produto
                    </Button>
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
          />
        )}
      </main>
    </div>
  );
}
