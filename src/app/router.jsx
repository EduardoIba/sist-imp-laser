import { ConfirmProvider } from '@/components/ui/confirm-provider.jsx';
import React from 'react';
import CloudApp from './CloudApp.jsx';
import { SidebarNavigationProvider } from '@/features/navigation/sidebar-navigation-context.jsx';
import { Navigate, createBrowserRouter, useLocation } from 'react-router';
import {
  canRoleAccessScreen,
  defaultScreenForRole,
  pathForScreen,
  ROUTE_PATH,
  screenForPath,
} from '@/features/navigation/screens.js';
import { ROLE } from '@/shared/auth/roles.js';
import { PURCHASE_RESET_VERSION } from '@/shared/data/storage.js';
import { PurchaseScreen } from '@/features/purchases/screens/index.jsx';
import { PurchasesProvider } from '@/features/purchases/workspace/PurchasesProvider.jsx';
import { Toaster } from '@/components/ui/sonner.jsx';

const cloudUrl = import.meta.env.VITE_SUPABASE_URL || import.meta.env.NEXT_PUBLIC_SUPABASE_URL;
const publishableKey =
  import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY ||
  import.meta.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY;

function LocalApplication() {
  const location = useLocation();
  const screen = screenForPath(location.pathname);
  if (!canRoleAccessScreen(ROLE.BUYER, screen))
    return <Navigate to={pathForScreen(defaultScreenForRole(ROLE.BUYER))} replace />;
  return (
    <SidebarNavigationProvider role={ROLE.BUYER}>
      <PurchasesProvider key={PURCHASE_RESET_VERSION}>
        <PurchaseScreen screen={screen} />
      </PurchasesProvider>
    </SidebarNavigationProvider>
  );
}

function ApplicationRoot() {
  return (
    <ConfirmProvider>
      <Toaster position="top-right" richColors />
      {cloudUrl && publishableKey ? (
        <CloudApp url={cloudUrl} publishableKey={publishableKey} />
      ) : (
        <LocalApplication />
      )}
    </ConfirmProvider>
  );
}

export const router = createBrowserRouter([
  ...[...new Set(Object.values(ROUTE_PATH))].map((path) => ({
    path,
    element: <ApplicationRoot />,
  })),
  { path: '*', element: <ApplicationRoot /> },
]);
