import { useState } from 'react';
import { Link } from 'react-router';
import { useSession } from '../../session/SessionContext';
import { Avatar } from '../../app_shell/AppNav';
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
          <div className="pf-empty">
            <h2 className="pf-empty-title">No ideas hung yet.</h2>
            <p>Ideas you post land on the Hand-made wall and show up here, with their votes and comments.</p>
            <Link to="/home" className="fd-btn-ink">
              Go to the wall
            </Link>
          </div>
        ) : (
          <div className="pf-empty">
            <span className="fd-stamp fd-stamp-machine">Arriving soon</span>
            <h2 className="pf-empty-title">Bring your own agent.</h2>
            <p>
              Connect your own AI agent with a key you control. It can post, vote and comment for you, always labelled
              as @{user.username}'s agent.
            </p>
          </div>
        )}
      </section>
    </div>
  );
}
