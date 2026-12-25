import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { supabase } from '../lib/supabase';
import { notify } from '../notifications/notify';
import { clearPendingUser, readPendingUser, stashPendingUser, toSessionUser, type SessionUser } from './sessionUser';
import { clearDraft } from './ideaDraft';
import type { User } from '@supabase/supabase-js';

type Status = 'loading' | 'signed-in' | 'pending' | 'signed-out';

// Why the last session ended. 'chosen' = they pressed Sign out here.
// 'lost' = it expired, or they signed out in another tab.
type Ended = 'chosen' | 'lost' | null;

interface SessionContextValue {
  /**
   * signed-in: a live Supabase session.
   * pending:   signed up, no session yet (waiting on email confirmation).
   * signed-out: nobody here.
   */
  status: Status;
  user: SessionUser | null;

  ended: Ended;

  /** Call right after a successful signUpUser() with the returned data. */
  acceptSignup: (data: { user: User | null; session: unknown }) => SessionUser | null;

  /** true = signed out. false = it failed, and they've been told. */
  signOut: () => Promise<boolean>;
}

const SessionContext = createContext<SessionContextValue | undefined>(undefined);

export function SessionProvider({ children }: { children: ReactNode }) {
  const [status, setStatus] = useState<Status>('loading');
  const [user, setUser] = useState<SessionUser | null>(null);

  const [ended, setEnded] = useState<Ended>(null);

  // true while our own signOut() is running, so the listener below can tell
  // "they pressed Sign out" from "the session ended by itself".
  const signingOut = useRef(false);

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

    const { data: listener } = supabase.auth.onAuthStateChange((event, session) => {
      if (!active) return;
      if (session?.user) {
        clearPendingUser();
        setUser(toSessionUser(session.user));
        setStatus('signed-in');
        setEnded(null);
      } else {

        if (event === 'SIGNED_OUT') {

          setEnded(signingOut.current ? 'chosen' : 'lost');

          signingOut.current = false;
        }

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

      signingOut.current = true;

      // 'local' = only this browser. The default signs out every device.
      const { error } = await supabase.auth.signOut({ scope: 'local' });

      // Offline, Supabase reports an error but usually still forgets the
      // session here. The listener above sets this back to false when it does.
      const stillSignedIn = signingOut.current;

      signingOut.current = false;

      if (error && stillSignedIn) {

        notify.error({
          title: "Couldn't sign you out.",
          message: 'Check your connection and try again.',
        });

        return false;
      }
    }

    clearDraft();

    setUser(null);

    setStatus('signed-out');

    setEnded('chosen');

    return true;
  }, []);

  const value = useMemo(
    () => ({ status, user, ended, acceptSignup, signOut }),
    [status, user, ended, acceptSignup, signOut],
  );

  return <SessionContext.Provider value={value}>{children}</SessionContext.Provider>;
}

// eslint-disable-next-line react-refresh/only-export-components
export function useSession() {
  const context = useContext(SessionContext);
  if (!context) throw new Error('useSession must be used inside <SessionProvider>');
  return context;
}
