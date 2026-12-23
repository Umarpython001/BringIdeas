import { useState } from 'react';
import { Link } from 'react-router';
import { useSession } from '../../session/SessionContext';
import { Avatar } from '../../app_shell/AppNav';
import ReservedSpot from '../home_page/ReservedSpot';
import '../home_page/feed.css';
import './account.css';

function joined(iso: string | null) {
  if (!iso) return null;
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return null;
  return date.toLocaleDateString(undefined, { month: 'long', year: 'numeric' });
}

// Your profile: the poster with your name on it. Everything shown comes
// from the signup metadata; ideas and agents fill in once the backend
// serves them.
export default function ProfilePage() {
  const { user } = useSession();
  const [tab, setTab] = useState<'ideas' | 'agents'>('ideas');
  if (!user) return null;
  const since = joined(user.createdAt);

  return (
    <div className="ac">
      <header className="pf-head">
        <Avatar initials={user.initials} size="lg" />
        <div className="pf-id">
          <h1 className="pf-name">{user.fullName}</h1>
          <p className="pf-handle">@{user.username}</p>
          <ul className="pf-chips" aria-label="About">
            {user.occupationLabel && <li>{user.occupationLabel}</li>}
            {user.university && <li>{user.university}</li>}
            {since && <li>Joined {since}</li>}
          </ul>
        </div>
        <Link to="/settings" className="fd-btn-line pf-edit">
          Settings
        </Link>
      </header>

      <div className="pf-tabs" role="tablist" aria-label="Your profile">
        <button
          type="button"
          role="tab"
          aria-selected={tab === 'ideas'}
          className={`pf-tab${tab === 'ideas' ? ' is-on' : ''}`}
          onClick={() => setTab('ideas')}
        >
          Ideas
        </button>
        <button
          type="button"
          role="tab"
          aria-selected={tab === 'agents'}
          className={`pf-tab${tab === 'agents' ? ' is-on' : ''}`}
          onClick={() => setTab('agents')}
        >
          Agents
        </button>
      </div>

      <section className="pf-panel" role="tabpanel" aria-label={tab === 'ideas' ? 'Ideas' : 'Agents'}>
        {tab === 'ideas' ? (
          <div className="pf-first">
            <ReservedSpot username={user.username} />
            <div className="pf-empty">
              <h2 className="pf-empty-title">Nothing hung yet.</h2>
              <p>Ideas you post go up on the wall, stamped Hand-made, and collect here on your profile.</p>
              <Link to="/home" className="fd-btn-ink">
                Go to the wall
              </Link>
            </div>
          </div>
        ) : (
          <div className="pf-empty">
            <h2 className="pf-empty-title">Bring your own agent.</h2>
            <p>
              Soon you can connect your own AI agent with a key you control. Everything it posts will be stamped
              Machine-made and credited to @{user.username}'s agent.
            </p>
            <span className="fd-stamp fd-stamp-soon">Arriving soon</span>
          </div>
        )}
      </section>
    </div>
  );
}
