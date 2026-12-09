import React, { useState } from 'react';
import { Button } from '@/components/ui/button.jsx';
import { Input } from '@/components/ui/input.jsx';
import { SelectField } from '@/components/ui/select-field.jsx';
import CatalogRecordsList from './CatalogRecordsList.jsx';
import { useCatalogRecords } from '../use-catalog-records.js';

const cardClassName =
  'min-w-0 rounded-[14px] bg-white p-[22px] px-6 max-[1100px]:p-[18px] max-[640px]:p-[14px]';
const fieldClassName = 'mb-2.5 block text-xs font-semibold text-[#435b7c]';
const inputClassName =
  'mt-1 min-h-[42px] w-full min-w-0 rounded-[7px] border border-transparent bg-[#eef3fb] px-[11px] py-[10px] text-[13px] text-[#172640] placeholder:text-[#657c9a]';
const buttonClassName =
  'inline-flex min-h-[42px] items-center justify-center gap-[7px] rounded-[9px] border border-[#146fe5] bg-[#146fe5] px-4 py-3 text-[13px] font-semibold leading-[1.2] text-white hover:bg-[#095ecb]';

const tabs = [
  ['suppliers', 'CNPJ de fornecedores'],
  ['products', 'Produtos'],
  ['equivalences', 'Equivalências'],
];

function CopyButton({ value }) {
  const [copied, setCopied] = useState(false);
  const canCopy = typeof navigator !== 'undefined' && Boolean(navigator.clipboard?.writeText);

  return (
    <Button
      type="button"
      variant="outline"
      className="h-8 min-h-8 rounded-lg border-[#d8e0eb] bg-white px-2.5 text-xs text-[#34445b] hover:bg-[#f8fafc] hover:text-[#34445b]"
      disabled={!value || !canCopy}
      onClick={async () => {
        try {
          await navigator.clipboard.writeText(value);
          setCopied(true);
          setTimeout(() => setCopied(false), 1400);
        } catch {
          setCopied(false);
        }
      }}
    >
      {copied ? 'Copiado' : 'Copiar'}
    </Button>
  );
}

function StatusBadge({ active, children }) {
  const className = active
    ? 'bg-emerald-50 text-emerald-700'
    : 'bg-slate-100 text-slate-600';
  return <span className={`inline-flex rounded-md px-2 py-1 text-[11px] font-semibold ${className}`}>{children}</span>;
}

function formatCnpj(value) {
  const digits = String(value || '').replace(/\D/g, '');
  if (digits.length !== 14) return value || '—';
  return digits.replace(/^(\d{2})(\d{3})(\d{3})(\d{4})(\d{2})$/, '$1.$2.$3/$4-$5');
}

function relation(value) {
  return Array.isArray(value) ? value[0] : value;
}

export default function Catalog({ api, suppliers, products, run, busy }) {
  const [activeTab, setActiveTab] = useState('suppliers');
  const [search, setSearch] = useState('');
  const { products: allProducts, equivalences, loading, error, reload } = useCatalogRecords(api);
  const activeSuppliers = suppliers.filter((supplier) => supplier.is_active);

  function selectTab(tab) {
    setActiveTab(tab);
    setSearch('');
  }

  function submit(name, keys) {
    return (event) => {
      event.preventDefault();
      const form = event.currentTarget;
      const data = new FormData(form);
      run(async () => {
        await api.rpc(name, Object.fromEntries(keys.map((key) => [key, data.get(key)])));
        form.reset();
        await reload();
      });
    };
  }

  const normalizedSearch = search.trim().toLocaleLowerCase('pt-BR');
  const matches = (...values) =>
    values.filter(Boolean).join(' ').toLocaleLowerCase('pt-BR').includes(normalizedSearch);
  const supplierRows = suppliers.filter((row) =>
    matches(row.legal_name, row.trade_name, row.cnpj, row.is_active ? 'ativo' : 'inativo'),
  );
  const productRows = allProducts.filter((row) =>
    matches(row.internal_code, row.name, row.unit, row.is_active ? 'ativo' : 'inativo'),
  );
  const equivalenceRows = equivalences.filter((row) => {
    const product = relation(row.products);
    const supplier = relation(row.suppliers);
    return matches(
      product?.internal_code,
      product?.name,
      supplier?.trade_name,
      supplier?.legal_name,
      row.supplier_product_code,
      row.source_unit,
      row.validation_status,
    );
  });

  const selectedTab = tabs.find(([key]) => key === activeTab)?.[1];
  const supplierSelect = (name) => (
    <SelectField className={inputClassName} required name={name}>
      <option value="">Selecione</option>
      {activeSuppliers.map((supplier) => (
        <option key={supplier.id} value={supplier.id}>
          {supplier.trade_name || supplier.legal_name}
        </option>
      ))}
    </SelectField>
  );

  const renderCreateCard = () => {
    if (activeTab === 'suppliers') {
      return (
        <form
          className={cardClassName}
          onSubmit={submit('set_supplier_cnpj', ['target', 'document'])}
        >
          <div className="mb-4">
            <p className="text-[10px] font-bold uppercase tracking-[0.08em] text-[#4381ca]">
              Cadastro de fornecedor
            </p>
            <h2 className="mt-1 text-[17px] font-semibold">Vincular CNPJ</h2>
          </div>
          <div className="grid grid-cols-2 gap-4 max-[640px]:grid-cols-1">
            <label className={fieldClassName}>
              Fornecedor
              {supplierSelect('target')}
            </label>
            <label className={fieldClassName}>
              CNPJ
              <Input
                className={inputClassName}
                name="document"
                inputMode="numeric"
                pattern="[0-9]{14}"
                maxLength={14}
                placeholder="14 dígitos, sem pontuação"
                required
              />
            </label>
          </div>
          <Button className={buttonClassName} disabled={busy}>
            Vincular CNPJ
          </Button>
        </form>
      );
    }

    if (activeTab === 'products') {
      return (
        <form
          className={cardClassName}
          onSubmit={submit('register_product', ['code', 'description', 'stock_unit'])}
        >
          <div className="mb-4">
            <p className="text-[10px] font-bold uppercase tracking-[0.08em] text-[#4381ca]">
              Catálogo interno
            </p>
            <h2 className="mt-1 text-[17px] font-semibold">Cadastrar produto</h2>
          </div>
          <div className="grid grid-cols-3 gap-4 max-[760px]:grid-cols-1">
            <label className={fieldClassName}>
              Código interno
              <Input className={inputClassName} name="code" required />
            </label>
            <label className={fieldClassName}>
              Descrição
              <Input className={inputClassName} name="description" required />
            </label>
            <label className={fieldClassName}>
              Unidade
              <Input className={inputClassName} name="stock_unit" required />
            </label>
          </div>
          <Button className={buttonClassName} disabled={busy}>
            Cadastrar produto
          </Button>
        </form>
      );
    }

    return (
      <form
        className={cardClassName}
        onSubmit={submit('validate_equivalence', [
          'product',
          'supplier',
          'external_code',
          'external_unit',
        ])}
      >
        <div className="mb-4">
          <p className="text-[10px] font-bold uppercase tracking-[0.08em] text-[#4381ca]">
            Correspondência de itens
          </p>
          <h2 className="mt-1 text-[17px] font-semibold">Validar equivalência</h2>
        </div>
        <div className="grid grid-cols-2 gap-4 max-[640px]:grid-cols-1">
          <label className={fieldClassName}>
            Produto interno
            <SelectField className={inputClassName} name="product" required>
              <option value="">Selecione</option>
              {products.map((product) => (
                <option key={product.id} value={product.id}>
                  {product.internal_code} · {product.name}
                </option>
              ))}
            </SelectField>
          </label>
          <label className={fieldClassName}>
            Fornecedor
            {supplierSelect('supplier')}
          </label>
          <label className={fieldClassName}>
            Código no fornecedor
            <Input className={inputClassName} name="external_code" required />
          </label>
          <label className={fieldClassName}>
            Unidade no fornecedor
            <Input className={inputClassName} name="external_unit" required />
          </label>
        </div>
        <Button className={buttonClassName} disabled={busy}>
          Validar equivalência
        </Button>
      </form>
    );
  };

  const renderList = () => {
    if (activeTab === 'suppliers') {
      return (
        <CatalogRecordsList
          title="Fornecedores e CNPJs"
          records={supplierRows}
          search={search}
          onSearch={setSearch}
          placeholder="Nome ou CNPJ"
          loading={false}
          emptyMessage="Nenhum fornecedor corresponde à busca."
          columns={[
            { label: 'Fornecedor', render: (row) => <strong>{row.trade_name || row.legal_name}</strong> },
            { label: 'Razão social', render: (row) => row.legal_name },
            { label: 'CNPJ', render: (row) => formatCnpj(row.cnpj) },
            {
              label: 'Situação',
              render: (row) => <StatusBadge active={row.is_active}>{row.is_active ? 'Ativo' : 'Inativo'}</StatusBadge>,
            },
            { label: 'Ação', render: (row) => <CopyButton value={row.cnpj} /> },
          ]}
        />
      );
    }

    if (activeTab === 'products') {
      return (
        <CatalogRecordsList
          title="Produtos cadastrados"
          records={productRows}
          search={search}
          onSearch={setSearch}
          placeholder="Código, descrição ou unidade"
          loading={loading}
          error={error}
          emptyMessage="Nenhum produto corresponde à busca."
          columns={[
            { label: 'Código interno', render: (row) => <strong>{row.internal_code}</strong> },
            { label: 'Descrição', render: (row) => row.name },
            { label: 'Unidade', render: (row) => row.unit },
            {
              label: 'Situação',
              render: (row) => <StatusBadge active={row.is_active}>{row.is_active ? 'Ativo' : 'Inativo'}</StatusBadge>,
            },
            { label: 'Ação', render: (row) => <CopyButton value={row.internal_code} /> },
          ]}
        />
      );
    }

    return (
      <CatalogRecordsList
        title="Equivalências cadastradas"
        records={equivalenceRows}
        search={search}
        onSearch={setSearch}
        placeholder="Produto, fornecedor ou código"
        loading={loading}
        error={error}
        emptyMessage="Nenhuma equivalência corresponde à busca."
        columns={[
          {
            label: 'Produto interno',
            render: (row) => {
              const product = relation(row.products);
              return <strong>{product ? `${product.internal_code} · ${product.name}` : 'Produto removido'}</strong>;
            },
          },
          {
            label: 'Fornecedor',
            render: (row) => {
              const supplier = relation(row.suppliers);
              return supplier?.trade_name || supplier?.legal_name || 'Fornecedor removido';
            },
          },
          { label: 'Código externo', render: (row) => row.supplier_product_code },
          { label: 'Unidade', render: (row) => row.source_unit },
          {
            label: 'Situação',
            render: (row) => (
              <StatusBadge active={row.validation_status === 'validated'}>
                {row.validation_status === 'validated'
                  ? 'Validada'
                  : row.validation_status === 'rejected'
                    ? 'Rejeitada'
                    : 'Pendente'}
              </StatusBadge>
            ),
          },
          { label: 'Ação', render: (row) => <CopyButton value={row.supplier_product_code} /> },
        ]}
      />
    );
  };

  return (
    <div className="min-w-0">
      <nav
        className="mb-4 flex flex-wrap gap-1.5 border-b border-[#e6ebf2] pb-3"
        role="tablist"
        aria-label="Tipos de cadastro fiscal"
      >
        {tabs.map(([key, label]) => (
          <Button
            key={key}
            type="button"
            variant="outline"
            role="tab"
            aria-selected={activeTab === key}
            className={`rounded-lg border px-[14px] py-2.5 text-[13px] ${activeTab === key ? 'border-[#176fe0] bg-[#eef4ff] font-semibold text-[#176fe0] hover:bg-[#e2edff] hover:text-[#176fe0]' : 'border-[#d8e0eb] bg-white text-[#53647c] hover:border-[#aab8cb] hover:bg-[#f8fafc] hover:text-[#34445b]'}`}
            onClick={() => selectTab(key)}
          >
            {label}
          </Button>
        ))}
      </nav>

      <section role="tabpanel" aria-label={selectedTab}>
        {renderCreateCard()}
        {renderList()}
      </section>
    </div>
  );
}
