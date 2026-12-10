import { useEffect, useMemo, useRef, useState } from 'react';
import { createSupabaseApi } from '../../shared/api/supabaseApi.js';

const sessionKey = 'importlaser-supabase-session';

export function useCloudSession(url, publishableKey) {
  const [session, setSession] = useState(() => {
    try {
      return JSON.parse(sessionStorage.getItem(sessionKey));
    } catch {
      return null;
    }
  });
  const token = useRef(session?.access_token);
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const [retryAt, setRetryAt] = useState(0);
  const signingIn = useRef(false);
  const api = useMemo(
    () => createSupabaseApi(url, publishableKey, session?.access_token),
    [url, publishableKey, session?.access_token],
  );

  function saveSession(next) {
    token.current = next?.access_token;
    if (next) sessionStorage.setItem(sessionKey, JSON.stringify(next));
    else sessionStorage.removeItem(sessionKey);
    setSession(next);
  }

  useEffect(() => {
    if (!retryAt) return undefined;
    const timeout = setTimeout(
      () => {
        setRetryAt(0);
        setError('');
      },
      Math.max(0, retryAt - Date.now()),
    );
    return () => clearTimeout(timeout);
  }, [retryAt]);

  useEffect(() => {
    if (!session) return undefined;
    const timeout = setTimeout(
      async () => {
        try {
          const next = await api.refresh(session.refresh_token);
          if (token.current === session.access_token) saveSession(next);
        } catch (failure) {
          if (token.current === session.access_token) {
            saveSession(null);
            setError(failure.message);
          }
        }
      },
      Math.max(0, (session.expires_at * 1000 || Date.now() + 3600000) - Date.now() - 60000),
    );
    return () => clearTimeout(timeout);
  }, [api, session]);

  async function signIn(event) {
    event.preventDefault();
    if (signingIn.current || retryAt > Date.now()) return;
    signingIn.current = true;
    const input = new FormData(event.currentTarget);
    setError('');
    setBusy(true);
    try {
      saveSession(
        await api.signIn(input.get('username'), input.get('password'), input.get('sector')),
      );
    } catch (failure) {
      if (failure.waitSeconds) setRetryAt(Date.now() + failure.waitSeconds * 1000);
      setError(failure.message);
    } finally {
      signingIn.current = false;
      setBusy(false);
    }
  }

  async function signOut() {
    try {
      await api.signOut();
    } catch (failure) {
      setError(failure.message);
    } finally {
      saveSession(null);
    }
  }

  return { api, session, error, setError, busy, retryAt, signIn, signOut };
}
