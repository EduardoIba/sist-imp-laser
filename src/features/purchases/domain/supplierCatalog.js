import { normalizeProductText } from '../../../shared/domain/productIdentity.js';

export const normalizeCnpj = (value = '') => value.toUpperCase().replace(/[.\/\s-]/g, '');

export function formatCnpj(value) {
  return normalizeCnpj(value)
    .replace(/^(.{2})(.+)$/, '$1.$2')
    .replace(/^(.{6})(.+)$/, '$1.$2')
    .replace(/^(.{10})(.+)$/, '$1/$2')
    .replace(/^(.{15})(.+)$/, '$1-$2');
}

export function validSupplierCnpj(value) {
  const document = normalizeCnpj(value);
  if (!/^[A-Z0-9]{12}\d{2}$/.test(document) || /^(\d)\1{13}$/.test(document)) return false;
  let base = document.slice(0, 12);
  for (let digit = 0; digit < 2; digit++) {
    const total = Array.from(base).reduce(
      (sum, character, index) =>
        sum + (character.charCodeAt(0) - 48) * (2 + ((base.length - index - 1) % 8)),
      0,
    );
    const remainder = total % 11;
    base += remainder < 2 ? 0 : 11 - remainder;
  }
  return base === document;
}

export const supplierName = (row) => row.trade_name || row.legal_name;

export function filterSuppliers(rows, search, status) {
  const name = normalizeProductText(search);
  const document = normalizeCnpj(search);
  return rows.filter(
    (row) =>
      (!status || row.is_active === (status === 'active')) &&
      (!search.trim() ||
        normalizeProductText([row.trade_name, row.legal_name].filter(Boolean).join(' ')).includes(
          name,
        ) ||
        (document && row.cnpj?.includes(document))),
  );
}
