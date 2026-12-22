import { useEffect, type ReactNode } from 'react';
import { Navigate, useLocation } from 'react-router';
import { useSession } from '../session/SessionContext';
import { notify } from '../notifications/notify';

function SignedOutRedirect() {
  const location = useLocation();
  useEffect(() => {
    notify.info({
      id: 'need-sign-in',
      title: 'Sign in to see the wall.',
      message: 'Your feed, profile and settings live behind your account.',
    });
  }, []);
  return <Navigate to="/login" replace state={{ from: location.pathname }} />;
}

// Guards signed-in routes. A "pending" user (signed up, email not yet
// confirmed) is let through; the feed shows them a confirm-your-email note.
export default function RequireSession({ children }: { children: ReactNode }) {
  const { status } = useSession();
  if (status === 'loading') {
    return <div className="ap-page-loading" aria-busy="true" aria-label="Loading your account" />;
  }
  if (status === 'signed-out') return <SignedOutRedirect />;
  return <>{children}</>;
}
