export const ROLE = Object.freeze({
  ADMINISTRATOR: 'administrador',
  BUYER: 'comprador',
  INSPECTOR: 'conferente',
  SELLER: 'vendedor',
});

export const ROLE_VALUES = Object.freeze(Object.values(ROLE));

export const ROLE_LABELS = Object.freeze({
  [ROLE.ADMINISTRATOR]: 'Administrador',
  [ROLE.BUYER]: 'Comprador',
  [ROLE.INSPECTOR]: 'Conferente',
  [ROLE.SELLER]: 'Vendedor',
});
