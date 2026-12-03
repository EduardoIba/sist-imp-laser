import React, { createContext, useContext } from 'react';
import { useReceivingController } from './use-receiving-controller.js';

const ReceivingContext = createContext(null);

export function ReceivingProvider({
  children,
  api,
  role,
  userId,
  company,
  companies,
  onCompanyChange,
  sessionError,
}) {
  const workflow = useReceivingController({ api, role, company });
  const value = {
    ...workflow,
    api,
    role,
    userId,
    company,
    companies,
    onCompanyChange,
    sessionError,
  };

  return <ReceivingContext.Provider value={value}>{children}</ReceivingContext.Provider>;
}

export function useReceiving() {
  const context = useContext(ReceivingContext);
  if (!context) throw new Error('useReceiving deve ser usado dentro de ReceivingProvider.');
  return context;
}
