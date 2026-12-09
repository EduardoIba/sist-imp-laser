import { useCallback, useContext, useMemo } from 'react';
import { SidebarNavigationContext } from './sidebar-navigation-context.jsx';
import { navigationItemsForRole } from './screens.js';

export function useSidebarNavigation() {
  const context = useContext(SidebarNavigationContext);
  if (!context) {
    throw new Error('useSidebarNavigation deve ser usado dentro de SidebarNavigationProvider.');
  }

  const items = useMemo(() => navigationItemsForRole(context.role), [context.role]);
  const onNavigate = useCallback((screen) => context.navigateTo(screen), [context.navigateTo]);
  const signOut = useCallback(async () => {
    if (!(await context.canSignOut())) return false;
    await context.logout?.();
    return true;
  }, [context.canSignOut, context.logout]);

  return { ...context, items, onNavigate, signOut };
}
