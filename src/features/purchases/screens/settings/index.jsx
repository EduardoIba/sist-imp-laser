import { Button } from '@/components/ui/button.jsx';
import { Input } from '@/components/ui/input.jsx';
import BackupPanel from '@/features/purchases/components/BackupPanel.jsx';
import PurchaseLayout from '../../layout/PurchaseLayout.jsx';
import { usePurchases } from '../../workspace/PurchasesProvider.jsx';
import React from 'react';

export default function SettingsScreen() {
  const {
    suppliers,
    db,
    newSupplier,
    setNewSupplier,
    addNewSupplier,
    addNewSeller,
    saveSeller,
    editingSeller,
    setEditingSeller,
    sellerName,
    setSellerName,
    form,
    deleteSeller,
    newSeller,
    setNewSeller,
    saveCloud,
  } = usePurchases();
  return (
    <PurchaseLayout title="Configurações">
      <div className="panel">
        <h2>Fornecedores</h2>
        <div className="chips">
          {suppliers.map((x) => (
            <span key={x}>{x}</span>
          ))}
        </div>
        <form className="addSeller" onSubmit={addNewSupplier}>
          <Input
            required
            aria-label="Nome do novo fornecedor"
            value={newSupplier}
            onChange={(event) => setNewSupplier(event.target.value)}
            placeholder="Nome do fornecedor"
          />
          <Button className="primary">Adicionar fornecedor</Button>
        </form>
        <h2>Vendedores</h2>
        <div className="chips">
          {db.sellers.map((x) => (
            <span key={x}>
              {x}{' '}
              <Button
                type="button"
                className="link"
                aria-label={`Editar vendedor ${x}`}
                onClick={() => {
                  setEditingSeller(x);
                  setSellerName(x);
                }}
              >
                Editar
              </Button>
              <Button
                type="button"
                className="link danger"
                aria-label={`Excluir vendedor ${x}`}
                onClick={() => deleteSeller(x)}
              >
                Excluir
              </Button>
            </span>
          ))}
        </div>
        {editingSeller !== null && (
          <form className="sellerEdit" onSubmit={saveSeller}>
            <label>
              Editar nome do vendedor
              <Input
                required
                autoFocus
                value={sellerName}
                onChange={(e) => setSellerName(e.target.value)}
              />
            </label>
            <div className="actions">
              <Button
                type="button"
                className="secondary"
                onClick={() => {
                  setEditingSeller(null);
                  setSellerName('');
                }}
              >
                Cancelar
              </Button>
              <Button className="primary" type="submit">
                Salvar vendedor
              </Button>
            </div>
          </form>
        )}
        <form className="addSeller" onSubmit={addNewSeller}>
          <Input
            value={newSeller}
            onChange={(e) => setNewSeller(e.target.value)}
            placeholder="Nome do vendedor"
          />
          <Button className="primary">Adicionar</Button>
        </form>
        <BackupPanel db={db} cloud={Boolean(saveCloud)} />
        {!saveCloud && <p className="muted">Os dados ficam neste navegador.</p>}
      </div>
    </PurchaseLayout>
  );
}
