import { Button } from '@/components/ui/button.jsx';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog.jsx';
import { Input } from '@/components/ui/input.jsx';
import BackupPanel from '@/features/purchases/components/BackupPanel.jsx';
import PurchaseLayout from '../../layout/PurchaseLayout.jsx';
import { usePurchases } from '../../workspace/PurchasesProvider.jsx';
import { Pencil, Plus, Search, Trash2 } from 'lucide-react';
import React from 'react';
import { panelClassName } from '../../components/purchase-reports/report-constants.js';

const searchKey = (value) =>
  String(value || '')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLocaleLowerCase('pt-BR')
    .trim();

export function CatalogCard({
  type,
  title,
  description,
  items,
  search,
  setSearch,
  openAdd,
  openEdit,
  onDelete,
  hidden = false,
}) {
  const singular = type === 'supplier' ? 'fornecedor' : 'vendedor';
  const filteredItems = items.filter((name) => searchKey(name).includes(searchKey(search)));
  return (
    <section
      id={`catalog-panel-${type}`}
      hidden={hidden}
      role="tabpanel"
      tabIndex={0}
      aria-labelledby={`catalog-tab-${type}`}
      className="min-w-0"
    >
      <header className="flex flex-wrap items-end justify-between gap-4 border-b border-[#edf1f6] pb-4">
        <div className="min-w-0">
          <div className="flex items-center gap-2.5">
            <h3 className="m-0 text-base font-semibold text-[#172b48]">{title}</h3>
            <span className="rounded-full bg-[#f1f5fb] px-2.5 py-1 text-xs font-semibold text-[#64748b]">
              {items.length}
            </span>
          </div>
          <p className="mb-0 mt-1.5 text-sm text-[#718096]">{description}</p>
        </div>
        <div className="flex w-full flex-wrap items-end gap-3 sm:w-auto">
          <label className="grid min-w-0 flex-1 gap-1.5 text-xs font-semibold text-[#53647c] sm:min-w-[220px]">
            Buscar {type === 'supplier' ? 'fornecedor' : 'vendedor'}
            <span className="relative">
              <Search
                aria-hidden="true"
                className="absolute left-3 top-1/2 -translate-y-1/2 text-[#8290a4]"
                size={16}
              />
              <Input
                type="search"
                aria-label={`Buscar ${type === 'supplier' ? 'fornecedores' : 'vendedores'} por nome`}
                value={search}
                onChange={(event) => setSearch(event.target.value)}
                placeholder="Digite um nome"
                className="pl-9!"
              />
            </span>
          </label>
          <Button
            type="button"
            size="sm"
            className="px-4! font-semibold! text-xs!"
            onClick={() => openAdd(type)}
          >
            <Plus aria-hidden="true" />
            Adicionar
          </Button>
        </div>
      </header>

      {filteredItems.length ? (
        <ul className="mt-1 max-h-[420px] divide-y divide-[#edf1f6] overflow-y-auto border-b border-[#edf1f6] p-0">
          {filteredItems.map((name) => (
            <li key={name} className="flex min-w-0 items-center justify-between gap-3 py-3">
              <span className="min-w-0 break-words text-sm font-medium text-[#34445c]">{name}</span>
              <div className="flex shrink-0 items-center gap-1.5 text-sm!">
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  aria-label={`Editar ${singular} ${name}`}
                  onClick={() => openEdit(type, name)}
                >
                  <Pencil aria-hidden="true" />
                  Editar
                </Button>
                <Button
                  type="button"
                  variant="ghost"
                  size="sm"
                  className="text-red-600 hover:bg-red-50 hover:text-red-700"
                  aria-label={`Excluir ${singular} ${name}`}
                  onClick={() => onDelete(type, name)}
                >
                  <Trash2 aria-hidden="true" />
                  Excluir
                </Button>
              </div>
            </li>
          ))}
        </ul>
      ) : (
        <p className="mb-0 mt-4 rounded-lg border border-dashed border-[#d9e2ef] bg-[#fafbfd] px-4 py-6 text-center text-sm text-[#718096]">
          {items.length
            ? `Nenhum ${singular} encontrado para “${search}”.`
            : `Nenhum ${singular} cadastrado. Adicione um para usar nas solicitações.`}
        </p>
      )}
    </section>
  );
}

export function CatalogDialog({
  catalogDialog,
  catalogName,
  setCatalogName,
  closeDialog,
  onSubmit,
}) {
  const title = catalogDialog
    ? `${catalogDialog.mode === 'add' ? 'Adicionar' : 'Editar'} ${catalogDialog.type === 'supplier' ? 'fornecedor' : 'vendedor'}`
    : '';
  const noun = catalogDialog?.type === 'supplier' ? 'fornecedor' : 'vendedor';
  const nounPlural = catalogDialog?.type === 'supplier' ? 'fornecedores' : 'vendedores';

  return (
    <Dialog open={Boolean(catalogDialog)} onOpenChange={(open) => !open && closeDialog()}>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>{title}</DialogTitle>
          <DialogDescription>
            {catalogDialog?.mode === 'add'
              ? `O nome ficará disponível para seleção nas solicitações de ${nounPlural}.`
              : `Atualize o nome deste ${noun}. O histórico associado será preservado.`}
          </DialogDescription>
        </DialogHeader>
        <form className="grid gap-5" onSubmit={onSubmit}>
          <label className="grid gap-2 text-sm font-medium text-[#43536a]">
            Nome do {noun}
            <Input
              autoFocus
              required
              value={catalogName}
              onChange={(event) => setCatalogName(event.target.value)}
              placeholder={noun === 'fornecedor' ? 'Ex.: Distribuidora Central' : 'Ex.: Ana Silva'}
            />
          </label>
          <DialogFooter>
            <Button type="button" variant="outline" onClick={closeDialog}>
              Cancelar
            </Button>
            <Button type="submit">
              {catalogDialog?.mode === 'add' ? 'Adicionar cadastro' : 'Salvar alterações'}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}

export function SettingsCatalogs({
  suppliers,
  sellers,
  openAdd,
  openEdit,
  onDelete,
  centralSuppliers = false,
}) {
  const [activeCatalog, setActiveCatalog] = React.useState(
    centralSuppliers ? 'seller' : 'supplier',
  );
  const [supplierSearch, setSupplierSearch] = React.useState('');
  const [sellerSearch, setSellerSearch] = React.useState('');

  return (
    <div className={panelClassName}>
      <div>
        <h2 className="mb-1 mt-0 text-lg font-semibold text-[#172b48]">Cadastros</h2>
        <p className="mb-4 text-sm text-[#718096]">
          {centralSuppliers
            ? 'Edite vendedores aqui. O catálogo central fica em Fornecedores.'
            : 'Gerencie fornecedores e vendedores disponíveis nas solicitações e compras.'}
        </p>
      </div>

      <div className="orderViews" role="tablist" aria-label="Cadastros de compras">
        {!centralSuppliers && (
          <Button
            type="button"
            role="tab"
            id="catalog-tab-supplier"
            aria-controls="catalog-panel-supplier"
            aria-selected={activeCatalog === 'supplier'}
            className={activeCatalog === 'supplier' ? 'active' : ''}
            onClick={() => setActiveCatalog('supplier')}
          >
            Fornecedores
            <span className="ml-1 rounded-full bg-[#f1f5fb] px-2 py-0.5 text-xs">
              {suppliers.length}
            </span>
          </Button>
        )}
        <Button
          type="button"
          role="tab"
          id="catalog-tab-seller"
          aria-controls="catalog-panel-seller"
          aria-selected={activeCatalog === 'seller'}
          className={activeCatalog === 'seller' ? 'active' : ''}
          onClick={() => setActiveCatalog('seller')}
        >
          Vendedores
          <span className="ml-1 rounded-full bg-[#f1f5fb] px-2 py-0.5 text-xs">
            {sellers.length}
          </span>
        </Button>
      </div>

      {!centralSuppliers && (
        <CatalogCard
          type="supplier"
          title="Fornecedores"
          description="Empresas que fornecem os produtos comprados."
          items={suppliers}
          search={supplierSearch}
          setSearch={setSupplierSearch}
          openAdd={openAdd}
          openEdit={openEdit}
          onDelete={onDelete}
          hidden={activeCatalog !== 'supplier'}
        />
      )}
      <CatalogCard
        type="seller"
        title="Vendedores"
        description="Pessoas responsáveis pelas solicitações de compra."
        items={sellers}
        search={sellerSearch}
        setSearch={setSellerSearch}
        openAdd={openAdd}
        openEdit={openEdit}
        onDelete={onDelete}
        hidden={activeCatalog !== 'seller'}
      />
    </div>
  );
}

export default function SettingsScreen() {
  const {
    suppliers,
    db,
    saveCloud,
    catalogDialog,
    catalogName,
    setCatalogName,
    openAdd,
    openEdit,
    closeDialog,
    saveCatalogEntry,
    deleteCatalogEntry,
  } = usePurchases();

  return (
    <PurchaseLayout title="Configurações">
      <SettingsCatalogs
        centralSuppliers={Boolean(saveCloud)}
        suppliers={suppliers}
        sellers={db.sellers}
        openAdd={openAdd}
        openEdit={openEdit}
        onDelete={deleteCatalogEntry}
      />

      <BackupPanel db={db} cloud={Boolean(saveCloud)} />
      {!saveCloud && <p className="mb-5 text-sm text-[#718096]">Os dados ficam neste navegador.</p>}

      <CatalogDialog
        catalogDialog={catalogDialog}
        catalogName={catalogName}
        setCatalogName={setCatalogName}
        closeDialog={closeDialog}
        onSubmit={saveCatalogEntry}
      />
    </PurchaseLayout>
  );
}
