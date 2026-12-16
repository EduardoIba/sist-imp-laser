import assert from 'node:assert/strict';
import test from 'node:test';
import {
  filterSuppliers,
  formatCnpj,
  normalizeCnpj,
  validSupplierCnpj,
} from './supplierCatalog.js';

test('Valida CNPJs numérico e alfanumérico pelos dígitos verificadores', () => {
  assert.equal(validSupplierCnpj('12.345.678/0001-95'), true);
  assert.equal(validSupplierCnpj('12.abc.345/01de-35'), true);
  assert.equal(validSupplierCnpj('12.ABC.345/01DE-36'), false);
  assert.equal(validSupplierCnpj('00.000.000/0000-00'), false);
  assert.equal(validSupplierCnpj('12.ABC.345/01DE-3X'), false);
  assert.equal(formatCnpj('12abc34501de35'), '12.ABC.345/01DE-35');
  assert.equal(normalizeCnpj('12.ABC.345/01DE-35'), '12ABC34501DE35');
});

test('Busca nome comercial e CNPJ e combina com situação', () => {
  const active = { trade_name: 'São José', cnpj: '12ABC34501DE35', is_active: true };
  const inactive = { legal_name: 'Fornecedor antigo', cnpj: null, is_active: false };
  assert.deepEqual(filterSuppliers([active, inactive], 'sao jose', 'active'), [active]);
  assert.deepEqual(filterSuppliers([active, inactive], '12.abc.345', ''), [active]);
  assert.deepEqual(filterSuppliers([active, inactive], '', 'inactive'), [inactive]);
});
