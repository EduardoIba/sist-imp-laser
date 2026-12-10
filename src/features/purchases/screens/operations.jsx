import { Button } from '@/components/ui/button.jsx';
import { Input } from '@/components/ui/input.jsx';
import { useSidebarNavigation } from '@/features/navigation/use-sidebar-navigation.js';
import { ROLE } from '@/shared/auth/roles.js';
import { normalizeProductText } from '@/shared/domain/productIdentity.js';
import React, { useEffect, useState } from 'react';
import BuyerLots from '../components/BuyerLots.jsx';
import PurchaseLayout from '../layout/PurchaseLayout.jsx';
import { usePurchases } from '../workspace/PurchasesProvider.jsx';

function Operations({ mode, title }) {
  const { api, company } = usePurchases();
  return (
    <PurchaseLayout title={title}>
      {api && company ? (
        <BuyerLots api={api} company={company} mode={mode} />
      ) : (
        <p className="panel">Este fluxo está disponível na conta conectada.</p>
      )}
    </PurchaseLayout>
  );
}

export function BuyerInboxScreen() {
  return <Operations mode="inbox" title="Solicitações recebidas" />;
}

export function BuyerLotsScreen() {
  return <Operations mode="lots" title="Lotes de compra" />;
}

function SupplierCatalog({ api, canManage }) {
  const [suppliers, setSuppliers] = useState([]);
  const [search, setSearch] = useState('');
  const [name, setName] = useState('');
  const [editing, setEditing] = useState(null);
  const [feedback, setFeedback] = useState('');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const [loading, setLoading] = useState(true);

  const load = () =>
    api.select('suppliers', {
      select: 'id,trade_name,legal_name,is_active',
      order: 'legal_name,id',
    });
  useEffect(() => {
    let current = true;
    load()
      .then((result) => {
        if (current) setSuppliers(result);
      })
      .catch((failure) => {
        if (current) setError(failure.message);
      })
      .finally(() => {
        if (current) setLoading(false);
      });
    return () => {
      current = false;
    };
  }, [api]);

  async function save(event) {
    event.preventDefault();
    setBusy(true);
    setError('');
    setFeedback('');
    try {
      await api.rpc('save_supplier_commercial_name', { target: editing, commercial_name: name });
      setName('');
      setEditing(null);
      setFeedback('Fornecedor salvo.');
      setSuppliers(await load());
    } catch (failure) {
      setError(failure.message);
    } finally {
      setBusy(false);
    }
  }

  const filtered = suppliers.filter((row) =>
    normalizeProductText([row.trade_name, row.legal_name].join(' ')).includes(
      normalizeProductText(search),
    ),
  );
  return (
    <section className="panel grid gap-4">
      <label className="grid gap-1">
        Pesquisar fornecedor
        <Input value={search} onChange={(event) => setSearch(event.target.value)} />
      </label>
      {canManage && (
        <form className="flex flex-wrap items-end gap-2" onSubmit={save}>
          <label className="grid min-w-0 flex-1 gap-1">
            {editing ? 'Editar nome comercial' : 'Novo nome comercial'}
            <Input
              required
              maxLength={120}
              value={name}
              onChange={(event) => setName(event.target.value)}
            />
          </label>
          <Button disabled={busy}>Salvar fornecedor</Button>
          {editing && (
            <Button
              type="button"
              variant="outline"
              onClick={() => {
                setEditing(null);
                setName('');
              }}
            >
              Cancelar
            </Button>
          )}
        </form>
      )}
      {error && <p role="alert">{error}</p>}
      {feedback && <p role="status">{feedback}</p>}
      {loading ? (
        <p role="status">Carregando fornecedores…</p>
      ) : !filtered.length ? (
        <p>Nenhum fornecedor encontrado.</p>
      ) : (
        <ul className="grid list-none gap-2 p-0">
          {filtered.map((row) => (
            <li
              className="flex min-w-0 flex-wrap items-center justify-between gap-2 rounded-lg border border-[#dce5f2] p-3"
              key={row.id}
            >
              <span className="[overflow-wrap:anywhere]">
                <strong>{row.trade_name || row.legal_name}</strong> ·{' '}
                {row.is_active ? 'Ativo' : 'Inativo'}
              </span>
              {canManage && (
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  onClick={() => {
                    setEditing(row.id);
                    setName(row.trade_name || row.legal_name);
                  }}
                >
                  Editar
                </Button>
              )}
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}

export function BuyerSuppliersScreen() {
  const { api } = usePurchases();
  const { role } = useSidebarNavigation();
  return (
    <PurchaseLayout title="Fornecedores">
      {api ? (
        <SupplierCatalog api={api} canManage={role === ROLE.ADMINISTRATOR} />
      ) : (
        <p className="panel">O catálogo central está disponível na conta conectada.</p>
      )}
    </PurchaseLayout>
  );
}
