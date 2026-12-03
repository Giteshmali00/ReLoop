import React, { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react';

interface RouterContextValue {
  pathname: string;
  search: string;
  hash: string;
  searchParams: URLSearchParams;
  navigate: (to: string, options?: { replace?: boolean }) => void;
  updateSearchParams: (updates: Record<string, string | null | undefined>, options?: { replace?: boolean }) => void;
}

const RouterContext = createContext<RouterContextValue | null>(null);

export function RouterProvider({ children }: { children: React.ReactNode }) {
  const [locationState, setLocationState] = useState(() => ({
    pathname: window.location.pathname || '/',
    search: window.location.search || '',
    hash: window.location.hash || '',
  }));

  useEffect(() => {
    const onPopState = () => {
      setLocationState({
        pathname: window.location.pathname || '/',
        search: window.location.search || '',
        hash: window.location.hash || '',
      });
    };
    window.addEventListener('popstate', onPopState);
    return () => window.removeEventListener('popstate', onPopState);
  }, []);

  const navigate = useCallback((to: string, options?: { replace?: boolean }) => {
    const targetUrl = new URL(to, window.location.origin);
    const nextHref = `${targetUrl.pathname}${targetUrl.search}${targetUrl.hash}`;
    if (options?.replace) {
      window.history.replaceState(null, '', nextHref);
    } else {
      window.history.pushState(null, '', nextHref);
    }
    setLocationState({
      pathname: targetUrl.pathname,
      search: targetUrl.search,
      hash: targetUrl.hash,
    });
    if (!targetUrl.hash) {
      window.scrollTo({ top: 0, behavior: 'auto' });
    }
  }, []);

  const searchParams = useMemo(() => new URLSearchParams(locationState.search), [locationState.search]);

  const updateSearchParams = useCallback(
    (updates: Record<string, string | null | undefined>, options?: { replace?: boolean }) => {
      const sp = new URLSearchParams(window.location.search);
      Object.entries(updates).forEach(([key, val]) => {
        if (val === undefined || val === null || val === '' || val === 'all' || val === 'false') {
          sp.delete(key);
        } else {
          sp.set(key, val);
        }
      });
      const qs = sp.toString();
      const next = `${window.location.pathname}${qs ? `?${qs}` : ''}`;
      if (options?.replace) {
        window.history.replaceState(null, '', next);
      } else {
        window.history.pushState(null, '', next);
      }
      setLocationState({
        pathname: window.location.pathname,
        search: qs ? `?${qs}` : '',
        hash: '',
      });
    },
    []
  );

  const value = useMemo(
    () => ({
      pathname: locationState.pathname,
      search: locationState.search,
      hash: locationState.hash,
      searchParams,
      navigate,
      updateSearchParams,
    }),
    [locationState, searchParams, navigate, updateSearchParams]
  );

  return <RouterContext.Provider value={value}>{children}</RouterContext.Provider>;
}

export function useRouter(): RouterContextValue {
  const ctx = useContext(RouterContext);
  if (!ctx) throw new Error('useRouter must be used inside RouterProvider');
  return ctx;
}
