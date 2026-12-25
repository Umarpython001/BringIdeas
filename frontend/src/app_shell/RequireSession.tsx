import { Fragment, useEffect, type ReactNode } from 'react';
import { Navigate, useLocation } from 'react-router';
import { useSession } from '../session/SessionContext';
import { notify } from '../notifications/notify';

function SignedOutRedirect() {

  const { ended } = useSession();

  const location = useLocation();

  useEffect(() => {

    // They pressed Sign out, so don't ask them to sign back in.
    if (ended === 'chosen') return;

    notify.info({
      id: 'need-sign-in',
      title: ended === 'lost' ? "You've been signed out." : 'Sign in to see the wall.',
      message:
        ended === 'lost'
          ? 'Sign in again to carry on where you stopped.'
          : 'Your feed, profile and settings live behind your account.',
    });
  }, [ended]);

  if (ended === 'chosen') return <Navigate to="/" replace />;

  // Remember the whole address, so filters like ?show=hand survive the login.
  return <Navigate to="/login" replace state={{ from: location.pathname + location.search }} />;
}

// Guards signed-in routes. A "pending" user (signed up, email not yet
// confirmed) is let through; the feed shows them a confirm-your-email note.
export default function RequireSession({ children }: { children: ReactNode }) {

  const { status, user } = useSession();

  if (status === 'loading') {
    return <div className="ap-page-loading" aria-busy="true" aria-label="Loading your account" />;
  }
  if (status === 'signed-out') return <SignedOutRedirect />;

  // The key makes the page start fresh if a different account signs in (from
  // another tab, say), so one person never sees another's half-filled page.
  return <Fragment key={user?.id}>{children}</Fragment>;
}
