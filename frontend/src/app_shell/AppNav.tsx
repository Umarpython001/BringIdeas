import { useEffect, useId, useRef, useState, type KeyboardEvent as ReactKeyboardEvent } from 'react';
import { Link, useNavigate } from 'react-router';
import { useSession } from '../session/SessionContext';
import { resetOnboarded } from '../session/sessionUser';
import { notify } from '../notifications/notify';
import './appShell.css';

function Caret({ open }: { open: boolean }) {
  return (
    <svg
      className={`ap-caret${open ? ' is-open' : ''}`}
      width="12"
      height="12"
      viewBox="0 0 12 12"
      aria-hidden="true"
    >
      <path d="M6 9L1 3h10Z" fill="currentColor" />
    </svg>
  );
}

function PlusIcon() {
  return (
    <svg width="12" height="12" viewBox="0 0 12 12" aria-hidden="true">
      <path d="M6 1v10M1 6h10" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" />
    </svg>
  );
}

export function Avatar({ initials, size = 'sm' }: { initials: string; size?: 'sm' | 'lg' }) {
  return (
    <span className={`ap-avatar ap-avatar-${size}`} aria-hidden="true">
      {initials}
    </span>
  );
}

// Top bar for signed-in routes: wordmark, the (not yet live) post action,
// and the avatar chip whose menu holds profile, settings and sign-out.
export default function AppNav({ minimal = false }: { minimal?: boolean }) {
  const { user, signOut } = useSession();
  const navigate = useNavigate();
  const [open, setOpen] = useState(false);
  const menuId = useId();
  const wrap = useRef<HTMLDivElement | null>(null);
  const trigger = useRef<HTMLButtonElement | null>(null);
  const menu = useRef<HTMLDivElement | null>(null);

  // Close on outside click and on Escape (captured first, so Escape closes
  // the menu before it reaches the notification slips).
  useEffect(() => {
    if (!open) return;
    const onPointer = (event: PointerEvent) => {
      if (wrap.current && !wrap.current.contains(event.target as Node)) setOpen(false);
    };
    const onKey = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        event.preventDefault();
        setOpen(false);
        trigger.current?.focus();
      }
    };
    document.addEventListener('pointerdown', onPointer);
    document.addEventListener('keydown', onKey, true);
    // Put focus on the first item when the menu opens.
    menu.current?.querySelector<HTMLElement>('[role="menuitem"]')?.focus();
    return () => {
      document.removeEventListener('pointerdown', onPointer);
      document.removeEventListener('keydown', onKey, true);
    };
  }, [open]);

  // Arrow keys move between menu items.
  const onMenuKey = (event: ReactKeyboardEvent<HTMLDivElement>) => {
    if (event.key !== 'ArrowDown' && event.key !== 'ArrowUp') return;
    event.preventDefault();
    const items = Array.from(menu.current?.querySelectorAll<HTMLElement>('[role="menuitem"]') ?? []);
    const index = items.indexOf(document.activeElement as HTMLElement);
    const next = event.key === 'ArrowDown' ? (index + 1) % items.length : (index - 1 + items.length) % items.length;
    items[next]?.focus();
  };

  const go = (to: string) => {
    setOpen(false);
    navigate(to);
  };

  const replay = () => {
    if (!user) return;
    resetOnboarded(user.id);
    go('/welcome');
  };

  const handleSignOut = async () => {
    setOpen(false);
    await signOut();
    notify.success({ title: "You're signed out.", message: 'Sign back in any time to pick up where you left off.' });
    navigate('/', { replace: true });
  };

  return (
    <nav className="bi-nav ap-nav" aria-label="Main">
      <Link className="bi-mark" to={user ? '/home' : '/'}>
        BringIdeas<span className="bi-mark-note">!</span>
      </Link>

      {user && (
        <div className="bi-actions">
          {!minimal && (
            <button
              type="button"
              className="ap-post"
              aria-disabled="true"
              onClick={() =>
                notify.info({
                  id: 'post-soon',
                  title: 'Posting opens soon.',
                  message: "The form is being built. You'll hang your first idea from here.",
                })
              }
            >
              <PlusIcon />
              <span className="ap-post-label">Post an idea</span>
              <span className="ap-post-short">Post</span>
              <span className="ap-soon">Soon</span>
            </button>
          )}

          <div className="ap-me-wrap" ref={wrap}>
            <button
              type="button"
              ref={trigger}
              className={`ap-me${open ? ' is-open' : ''}`}
              aria-haspopup="menu"
              aria-expanded={open}
              aria-controls={menuId}
              onClick={() => setOpen((value) => !value)}
            >
              <Avatar initials={user.initials} />
              <span className="ap-me-name">@{user.username}</span>
              <Caret open={open} />
            </button>

            {open && (
              <div className="ap-menu" id={menuId} role="menu" ref={menu} onKeyDown={onMenuKey}>
                <div className="ap-menu-head">
                  <Avatar initials={user.initials} size="lg" />
                  <div>
                    <p className="ap-menu-name">{user.fullName}</p>
                    <p className="ap-menu-meta">
                      @{user.username}
                      {user.occupationLabel && ` · ${user.occupationLabel}`}
                      {user.university && ` · ${user.university}`}
                    </p>
                  </div>
                </div>
                <button type="button" role="menuitem" className="ap-item" onClick={() => go('/profile')}>
                  Your profile
                </button>
                <button type="button" role="menuitem" className="ap-item" onClick={() => go('/settings')}>
                  Settings
                </button>
                <button type="button" role="menuitem" className="ap-item" onClick={replay}>
                  Replay the walkthrough
                </button>
                <button type="button" role="menuitem" className="ap-item ap-item-out" onClick={handleSignOut}>
                  Sign out
                </button>
              </div>
            )}
          </div>
        </div>
      )}
    </nav>
  );
}
