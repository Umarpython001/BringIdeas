import { createContext, useCallback, useContext, useEffect, useMemo, useState, type ReactNode } from 'react';
import { supabase } from '../lib/supabase';
import { notify } from '../notifications/notify';
import { clearPendingUser, readPendingUser, stashPendingUser, toSessionUser, type SessionUser } from './sessionUser';
import type { User } from '@supabase/supabase-js';

type Status = 'loading' | 'signed-in' | 'pending' | 'signed-out';

interface SessionContextValue {
  /**
   * signed-in: a live Supabase session.
   * pending:   signed up, no session yet (waiting on email confirmation).
   * signed-out: nobody here.
   */
  status: Status;
  user: SessionUser | null;
  /** Call right after a successful signUpUser() with the returned data. */
  acceptSignup: (data: { user: User | null; session: unknown }) => SessionUser | null;
  signOut: () => Promise<void>;
}

const SessionContext = createContext<SessionContextValue | undefined>(undefined);

export function SessionProvider({ children }: { children: ReactNode }) {
  const [status, setStatus] = useState<Status>('loading');
  const [user, setUser] = useState<SessionUser | null>(null);

  useEffect(() => {
    let active = true;

    const fallBackToPending = () => {
      const pending = readPendingUser();
      setUser(pending);
      setStatus(pending ? 'pending' : 'signed-out');
    };

    if (!supabase) {
      fallBackToPending();
      return;
    }

    supabase.auth
      .getSession()
      .then(({ data }) => {
        if (!active) return;
        if (data.session?.user) {
          clearPendingUser();
          setUser(toSessionUser(data.session.user));
          setStatus('signed-in');
        } else {
          fallBackToPending();
        }
      })
      .catch(() => {
        if (active) fallBackToPending();
      });

    const { data: listener } = supabase.auth.onAuthStateChange((_event, session) => {
      if (!active) return;
      if (session?.user) {
        clearPendingUser();
        setUser(toSessionUser(session.user));
        setStatus('signed-in');
      } else {
        fallBackToPending();
      }
    });

    return () => {
      active = false;
      listener.subscription.unsubscribe();
    };
  }, []);

  const acceptSignup = useCallback((data: { user: User | null; session: unknown }) => {
    if (!data.user) return null;
    const next = toSessionUser(data.user);
    setUser(next);
    if (data.session) {
      clearPendingUser();
      setStatus('signed-in');
    } else {
      stashPendingUser(next);
      setStatus('pending');
    }
    return next;
  }, []);

  const signOut = useCallback(async () => {
    clearPendingUser();
    if (supabase) {
      const { error } = await supabase.auth.signOut();
      if (error) {
        notify.error({
          title: "Couldn't sign you out.",
          message: 'Check your connection and try again.',
        });
        return;
      }
    }
    setUser(null);
    setStatus('signed-out');
  }, []);

  const value = useMemo(
    () => ({ status, user, acceptSignup, signOut }),
    [status, user, acceptSignup, signOut],
  );

  return <SessionContext.Provider value={value}>{children}</SessionContext.Provider>;
}

// eslint-disable-next-line react-refresh/only-export-components
export function useSession() {
  const context = useContext(SessionContext);
  if (!context) throw new Error('useSession must be used inside <SessionProvider>');
  return context;
}
