import { useContext, useState, useEffect } from 'react';
import { SidebarNavigationContext } from './sidebar-navigation-context.jsx';

// Keep filters only for the active company and session, across route unmounts.
export function useSectorFilter(key, initial) {
  const filters = useContext(SidebarNavigationContext)?.filters;
  const restore = () => (filters?.has(key) ? filters.get(key) : initial);
  const [scope, setScope] = useState({ filters, key });
  const [value, setValue] = useState(restore);
  if (scope.filters !== filters || scope.key !== key) {
    setScope({ filters, key });
    setValue(restore);
  }
  useEffect(() => {
    filters?.set(key, value);
  }, [filters, key, value]);
  return [value, setValue];
}
