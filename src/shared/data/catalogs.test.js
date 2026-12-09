import test from 'node:test';
import assert from 'node:assert/strict';
import { addSupplier, getSuppliers, removeSupplier, renameSupplier } from './catalogs.js';
import { addSeller, removeSeller } from './sellers.js';
import { parseMessage } from '../../features/purchases/domain/whatsapp.js';
const source = () => ({
  suppliers: ['Master'],
  sellers: ['Cardoso'],
  requests: [{ id: 'keep', seller: 'Cardoso', purchasedQty: 2, unitCost: 10, status: 'Comprado' }],
  imports: [{ id: 'keep' }],
});
test('Novo fornecedor mantém cadastros e histórico e passa a ser reconhecido na importação', () => {
  const db = source(),
    next = addSupplier(db, '  Nova   Distribuidora ');
  assert.deepEqual(getSuppliers(next), ['Master', 'Nova Distribuidora']);
  assert.strictEqual(next.requests, db.requests);
  assert.strictEqual(next.sellers, db.sellers);
  assert.equal(db.suppliers.length, 1);
  const parsed = parseMessage('NOVA DISTRIBUIDORA BR\nCardoso\nCliente: Livre\n1 - Produto 10,00', {
    suppliers: next.suppliers,
    sellers: next.sellers,
  });
  assert.equal(parsed.items[0].supplier, 'Nova Distribuidora');
});
test('Fornecedor vazio ou duplicado com diferença de caixa/acentos/espaços é rejeitado', () => {
  assert.throws(() => addSupplier(source(), ' '));
  assert.throws(() => addSupplier(source(), ' MASTER '));
  assert.throws(() => addSupplier({ ...source(), suppliers: ['São José'] }, 'SAO   JOSE'));
});
test('Editar fornecedor atualiza solicitações e regras de importação preservando histórico', () => {
  const original = source();
  const db = {
    ...original,
    suppliers: ['Master', 'RHB'],
    requests: original.requests.map((request) => ({ ...request, supplier: 'Master' })),
    whatsappRules: { aliases: 'MASTER_BR=Master\nRHB_ONLINE=RHB' },
  };
  const next = renameSupplier(db, 'Master', ' Distribuidora   Central ');

  assert.deepEqual(next.suppliers, ['Distribuidora Central', 'RHB']);
  assert.equal(next.requests[0].supplier, 'Distribuidora Central');
  assert.equal(next.whatsappRules.aliases, 'MASTER_BR=Distribuidora Central\nRHB_ONLINE=RHB');
  assert.equal(db.requests[0].supplier, 'Master');
});
test('Excluir fornecedor preserva solicitações e remove regras de importação órfãs', () => {
  const db = {
    ...source(),
    suppliers: ['Master', 'RHB'],
    whatsappRules: { aliases: 'MASTER_BR=Master\nRHB_ONLINE=RHB' },
  };
  const next = removeSupplier(db, 'Master');

  assert.deepEqual(next.suppliers, ['RHB']);
  assert.strictEqual(next.requests, db.requests);
  assert.equal(next.whatsappRules.aliases, 'RHB_ONLINE=RHB');
  assert.deepEqual(db.suppliers, ['Master', 'RHB']);
  assert.throws(() => removeSupplier(next, 'Outro'));
});
test('Adicionar vendedor normaliza espaços e rejeita duplicados sem alterar histórico', () => {
  const db = source();
  const next = addSeller(db, '  Ana   Silva ');

  assert.deepEqual(next.sellers, ['Cardoso', 'Ana Silva']);
  assert.strictEqual(next.requests, db.requests);
  assert.throws(() => addSeller(next, ' ana silva '));
  assert.equal(db.sellers.length, 1);
});
test('Excluir vendedor remove apenas do cadastro ativo e mantém histórico integral', () => {
  const db = source(),
    next = removeSeller(db, 'Cardoso');
  assert.deepEqual(next.sellers, []);
  assert.strictEqual(next.requests, db.requests);
  assert.strictEqual(next.imports, db.imports);
  assert.equal(next.requests[0].seller, 'Cardoso');
  assert.equal(next.requests[0].purchasedQty, 2);
  assert.deepEqual(db.sellers, ['Cardoso']);
  assert.throws(() => removeSeller(db, 'Outro'));
});
