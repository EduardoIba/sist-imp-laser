import React, { createContext, useCallback, useMemo, useRef, useState } from 'react';
import { useLocation, useNavigate } from 'react-router';
import { ROLE, ROLE_LABELS } from '../../shared/auth/roles.js';
import { canRoleAccessScreen, pathForScreen, screenForPath } from './screens.js';

export const SidebarNavigationContext = createContext(null);

export function SidebarNavigationProvider({ role, onSignOut, children, companyId }) {
  const filters = useMemo(() => new Map(), [companyId, role]);
  const location = useLocation();
  const navigate = useNavigate();
  const screen = screenForPath(location.pathname);
  const [navigationSequence, setNavigationSequence] = useState(0);
  const guardRef = useRef(null);
  const navigationHandlerRef = useRef(null);
  const busyRef = useRef(false);
  const [navigationDisabled, setNavigationDisabled] = useState(false);

  React.useEffect(() => {
    setNavigationSequence((sequence) => sequence + 1);
  }, [location.pathname]);

  const setNavigationBusy = useCallback((disabled) => {
    busyRef.current = disabled;
    setNavigationDisabled(disabled);
  }, []);

  const registerNavigationGuard = useCallback(
    (guard) => {
      guardRef.current = guard;
      return () => {
        if (guardRef.current === guard) {
          guardRef.current = null;
          setNavigationBusy(false);
        }
      };
    },
    [setNavigationBusy],
  );

  const registerNavigationHandler = useCallback((handler) => {
    navigationHandlerRef.current = handler;
    return () => {
      if (navigationHandlerRef.current === handler) navigationHandlerRef.current = null;
    };
  }, []);

  const navigateTo = useCallback(
    async (nextScreen) => {
      const targetPath = pathForScreen(nextScreen);
      if (!targetPath || !canRoleAccessScreen(role, nextScreen)) return false;
      if (busyRef.current) return false;
      if (guardRef.current && !(await guardRef.current())) return false;
      navigationHandlerRef.current?.(nextScreen);
      if (location.pathname !== targetPath) navigate(targetPath);
      return true;
    },
    [location.pathname, navigate, role],
  );

  const setActiveScreen = useCallback(
    (nextScreen) => {
      const targetPath = pathForScreen(nextScreen);
      if (targetPath && canRoleAccessScreen(role, nextScreen) && location.pathname !== targetPath) {
        navigate(targetPath);
      }
    },
    [location.pathname, navigate, role],
  );

  const canSignOut = useCallback(async () => {
    if (busyRef.current) return false;
    if (guardRef.current && !(await guardRef.current())) return false;
    return true;
  }, []);

  const value = useMemo(
    () => ({
      filters,
      role,
      roleLabel: ROLE_LABELS[role] || '',
      accessLabel: role === ROLE.ADMINISTRATOR ? 'Acesso Master' : 'Acesso operacional',
      screen,
      navigationSequence,
      setActiveScreen,
      navigateTo,
      registerNavigationGuard,
      registerNavigationHandler,
      setNavigationBusy,
      canSignOut,
      logout: onSignOut,
      navigationDisabled,
    }),
    [
      filters,
      role,
      onSignOut,
      screen,
      navigationSequence,
      setActiveScreen,
      navigateTo,
      registerNavigationGuard,
      registerNavigationHandler,
      setNavigationBusy,
      canSignOut,
      navigationDisabled,
    ],
  );

  return (
    <SidebarNavigationContext.Provider value={value}>{children}</SidebarNavigationContext.Provider>
  );
}
