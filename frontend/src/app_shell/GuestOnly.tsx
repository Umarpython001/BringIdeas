import type { ReactNode } from 'react';
import { Navigate, useLocation } from 'react-router';
import { useSession } from '../session/SessionContext';

// The opposite of RequireSession: wraps the login and signup pages, so someone
// who is already signed in goes to the app instead of seeing the form.
export default function GuestOnly({ to, children }: { to: string; children: ReactNode }) {

  const { status } = useSession();

  const location = useLocation();

  if (status === 'loading') {
    return <div className="ap-page-loading" aria-busy="true" aria-label="Loading your account" />;
  }

  // state.from is the page they wanted before RequireSession sent them here.
  if (status === 'signed-in') return <Navigate to={location.state?.from ?? to} replace />;

  return <>{children}</>;
}
