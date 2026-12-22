import React, { useEffect } from 'react';
import { Navigate, useLocation } from 'react-router';
import { Occurrences } from '../features/receiving/components/ReceivingShared.jsx';
import ReceivingScreen from '../features/receiving/screens/index.jsx';
import { ReceivingProvider } from '../features/receiving/workspace/ReceivingProvider.jsx';
import LoginScreen from '../features/auth/LoginScreen.jsx';
import AccountPasswordScreen from '../features/auth/AccountPasswordScreen.jsx';
import CompanyAccess from '../features/companies/CompanyAccess.jsx';
import SellerRequests from '../features/purchases/components/SellerRequests.jsx';
import { PurchasesProvider } from '../features/purchases/workspace/PurchasesProvider.jsx';
import { PurchaseScreen } from '../features/purchases/screens/index.jsx';
import { SidebarNavigationProvider } from '../features/navigation/sidebar-navigation-context.jsx';
import {
  canRoleAccessScreen,
  defaultScreenForRole,
  pathForScreen,
  ROUTE_PATH,
  screenForPath,
  SCREEN,
} from '../features/navigation/screens.js';
import { useSidebarNavigation } from '../features/navigation/use-sidebar-navigation.js';
import { ROLE } from '../shared/auth/roles.js';
import { isHomologationProject } from '../shared/auth/homologationAccounts.js';
import { usePurchaseCloudData } from './hooks/use-purchase-cloud-data.js';
import { useCloudSession } from './hooks/use-cloud-session.js';
import { useCompanyContext } from './hooks/use-company-context.js';

export default function CloudApp({ url, publishableKey }) {
  const location = useLocation();
  const { api, session, error, setError, busy, retryAt, signIn, signOut } = useCloudSession(
    url,
    publishableKey,
  );
  const companyContext = useCompanyContext(api, session, setError);
  const { role } = companyContext;

  if (location.pathname === '/senha') return <AccountPasswordScreen api={api} />;
  if (!session && location.pathname !== ROUTE_PATH.LOGIN)
    return <Navigate to={ROUTE_PATH.LOGIN} replace state={{ from: location.pathname }} />;
  if (!session)
    return (
      <LoginScreen
        key="login"
        onSubmit={signIn}
        busy={busy}
        retryAt={retryAt}
        error={error}
        showRecovery
        showHomologationAccounts={isHomologationProject(url)}
      />
    );
  if (!role || companyContext.loading)
    return <LoginScreen key="profile" checkingProfile onSignOut={signOut} error={error} />;

  const screen = screenForPath(location.pathname);
  const requestedScreen = screenForPath(location.state?.from || '');
  const allowedRequestedScreen = canRoleAccessScreen(role, requestedScreen)
    ? requestedScreen
    : defaultScreenForRole(role);
  const needsDefaultRoute =
    location.pathname === ROUTE_PATH.HOME ||
    location.pathname === ROUTE_PATH.LOGIN ||
    !canRoleAccessScreen(role, screen);
  if (needsDefaultRoute) {
    const destination =
      needsDefaultRoute && location.pathname === ROUTE_PATH.LOGIN
        ? allowedRequestedScreen
        : defaultScreenForRole(role);
    const destinationPath = pathForScreen(destination);
    if (location.pathname !== destinationPath)
      return <Navigate to={destinationPath} replace state={null} />;
  }

  return (
    <SidebarNavigationProvider
      companyId={companyContext.companyId}
      key={session.user?.id}
      role={role}
      onSignOut={signOut}
    >
      <AuthenticatedCloudApp
        api={api}
        session={session}
        error={error}
        setError={setError}
        companyContext={companyContext}
      />
    </SidebarNavigationProvider>
  );
}

function AuthenticatedCloudApp({ api, session, error, setError, companyContext }) {
  const { role, companies, companyId, selectCompany, refreshCompanies, loading } = companyContext;
  const { screen, navigateTo, signOut } = useSidebarNavigation();
  const activeCompany = companies.find((row) => row.company_id === companyId);
  const isReceivingScreen = screen.startsWith('receiving.');
  const workspaceArea = screen.startsWith('buyer.') ? 'buyer' : null;
  const {
    workspace,
    loading: workspaceLoading,
    ready: workspaceReady,
    saveBuyer,
    resolve,
  } = usePurchaseCloudData(api, session, role, workspaceArea, setError, screen);

  useEffect(() => {
    if (!activeCompany && role === ROLE.ADMINISTRATOR && screen !== SCREEN.ADMIN_COMPANIES) {
      navigateTo(SCREEN.ADMIN_COMPANIES);
    }
  }, [activeCompany, navigateTo, role, screen]);

  if (loading || workspaceLoading || !workspaceReady)
    return <LoginScreen key="profile" checkingProfile onSignOut={signOut} error={error} />;

  if (screen === SCREEN.ADMIN_COMPANIES || (!activeCompany && role === ROLE.ADMINISTRATOR))
    return (
      <CompanyAccess
        api={api}
        role={role}
        company={activeCompany}
        companies={companies}
        onChanged={refreshCompanies}
        onSelect={(id) => {
          selectCompany(id);
          navigateTo(SCREEN.BUYER_DASHBOARD);
        }}
      />
    );
  if (!activeCompany)
    return (
      <LoginScreen
        key="company"
        checkingProfile
        onSignOut={signOut}
        error="Seu perfil não tem acesso a uma empresa ativa. Solicite acesso ao administrador."
      />
    );
  if (screen.startsWith('seller.'))
    return (
      <SellerRequests
        key={`${session.user?.id}:${activeCompany.company_id}`}
        api={api}
        company={activeCompany}
        companies={companies}
        onCompanyChange={selectCompany}
        userId={session.user?.id}
      />
    );
  if (isReceivingScreen)
    return (
      <ReceivingProvider
        key={activeCompany.company_id}
        api={api}
        role={role}
        company={activeCompany}
        companies={companies}
        onCompanyChange={selectCompany}
        userId={session.user?.id}
        sessionError={error}
      >
        <ReceivingScreen />
      </ReceivingProvider>
    );

  return (
    <PurchasesProvider
      buyerId={session.user?.id}
      cloudData={workspace}
      saveCloud={saveBuyer}
      sessionError={error}
      occurrences={<Occurrences alerts={workspace.alerts || []} onResolve={resolve} />}
      company={activeCompany}
      companyOptions={companies}
      onCompanyChange={selectCompany}
      api={api}
    >
      <PurchaseScreen screen={screen} />
    </PurchasesProvider>
  );
}
