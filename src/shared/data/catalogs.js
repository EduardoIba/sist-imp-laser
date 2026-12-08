// The same supplier catalog is used by the app, importer and save validation.
export const DEFAULT_SUPPLIERS = ['Master', 'Potencial', 'Imprime', 'FA Print', 'RHB'];
export function getSuppliers(db) {
  return Array.isArray(db.suppliers) ? db.suppliers : DEFAULT_SUPPLIERS;
}
const normalizeSupplier = (value) => value.trim().replace(/\s+/g, ' ');
const supplierKey = (text) =>
  text
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .trim()
    .replace(/\s+/g, ' ')
    .toLocaleLowerCase('pt-BR');

export function addSupplier(db, value) {
  const name = normalizeSupplier(value);
  if (!name) throw new Error('Informe o nome do fornecedor.');
  if (getSuppliers(db).some((supplier) => supplierKey(supplier) === supplierKey(name)))
    throw new Error('Já existe um fornecedor com esse nome.');
  return { ...db, suppliers: [...getSuppliers(db), name] };
}

export function renameSupplier(db, previous, value) {
  const name = normalizeSupplier(value);
  if (!name) throw new Error('Informe o nome do fornecedor.');
  const suppliers = getSuppliers(db);
  if (!suppliers.includes(previous)) throw new Error('Fornecedor não encontrado.');
  if (
    suppliers.some(
      (supplier) => supplier !== previous && supplierKey(supplier) === supplierKey(name),
    )
  )
    throw new Error('Já existe um fornecedor com esse nome.');
  const whatsappRules = db.whatsappRules?.aliases
    ? {
        ...db.whatsappRules,
        aliases: db.whatsappRules.aliases
          .split('\n')
          .map((line) => {
            const separator = line.indexOf('=');
            return separator >= 0 && line.slice(separator + 1).trim() === previous
              ? `${line.slice(0, separator)}=${name}`
              : line;
          })
          .join('\n'),
      }
    : db.whatsappRules;

  return {
    ...db,
    suppliers: suppliers.map((supplier) => (supplier === previous ? name : supplier)),
    requests: db.requests.map((request) =>
      request.supplier === previous ? { ...request, supplier: name } : request,
    ),
    ...(whatsappRules ? { whatsappRules } : {}),
  };
}

export function removeSupplier(db, name) {
  const suppliers = getSuppliers(db);
  if (!suppliers.includes(name)) throw new Error('Fornecedor não encontrado.');
  const whatsappRules = db.whatsappRules?.aliases
    ? {
        ...db.whatsappRules,
        aliases: db.whatsappRules.aliases
          .split('\n')
          .filter((line) => {
            const separator = line.indexOf('=');
            return separator < 0 || line.slice(separator + 1).trim() !== name;
          })
          .join('\n'),
      }
    : db.whatsappRules;
  return {
    ...db,
    suppliers: suppliers.filter((supplier) => supplier !== name),
    ...(whatsappRules ? { whatsappRules } : {}),
  };
}
