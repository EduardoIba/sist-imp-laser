import React, { createContext, useContext } from 'react';
import { usePurchasesController } from './use-purchases-controller.js';

const PurchasesContext = createContext(null);

export function PurchasesProvider({ children, ...workspaceProps }) {
  const workspace = usePurchasesController(workspaceProps);
  return <PurchasesContext.Provider value={workspace}>{children}</PurchasesContext.Provider>;
}

export function usePurchases() {
  const workspace = useContext(PurchasesContext);
  if (!workspace) throw new Error('usePurchases deve ser usado dentro de PurchasesProvider.');
  return workspace;
}
