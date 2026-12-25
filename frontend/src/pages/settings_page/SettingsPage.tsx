import { useNavigate } from 'react-router';
import { useSession } from '../../session/SessionContext';
import { resetOnboarded } from '../../session/sessionUser';
import { notify } from '../../notifications/notify';
import '../home_page/feed.css';
import '../profile_page/account.css';

// Settings — calm controls. Account details are read from the signup
// metadata; editing them arrives with the profile API.
export default function SettingsPage() {
  const { user, status, signOut } = useSession();
  const navigate = useNavigate();
  if (!user) return null;

  const rows: [string, string][] = [
    ['Name', user.fullName],
    ['Username', `@${user.username}`],
    ['Email', user.email],
    ['Age', user.age ? String(user.age) : 'Not set'],
    ['What you do', user.occupationLabel || 'Not set'],
    ['School / university', user.university ?? 'Not set'],
  ];

  const replay = () => {
    resetOnboarded(user.id);
    navigate('/welcome');
  };

  const handleSignOut = async () => {

    // signOut() shows its own message when it fails.
    if (!(await signOut())) return;

    notify.success({ title: "You're signed out.", message: 'Sign back in any time to pick up where you left off.' });
    navigate('/', { replace: true });
  };

  return (
    <div className="ac">
      <h1 className="st-title">Settings</h1>

      <section className="st-sec" aria-labelledby="st-account">
        <div className="st-sec-head">
          <h2 id="st-account">Account</h2>
          <p>What you told us when you signed up. Only your name, username and what you do are public.</p>
        </div>
        <dl className="st-list">
          {rows.map(([label, value]) => (
            <div className="st-row" key={label}>
              <dt>{label}</dt>
              <dd>
                {value}
                {label === 'Email' && (
                  <span className={`st-flag${user.emailConfirmed && status === 'signed-in' ? ' is-ok' : ''}`}>
                    {user.emailConfirmed && status === 'signed-in' ? 'Confirmed' : 'Not confirmed'}
                  </span>
                )}
              </dd>
            </div>
          ))}
        </dl>
        <p className="st-note">Editing these details is coming soon.</p>
      </section>

      <section className="st-sec" aria-labelledby="st-walk">
        <div className="st-sec-head">
          <h2 id="st-walk">Walkthrough</h2>
          <p>The three-step tour of the wall and the game.</p>
        </div>
        <button type="button" className="fd-btn-line" onClick={replay}>
          Replay the walkthrough
        </button>
      </section>

      <section className="st-sec" aria-labelledby="st-agents">
        <div className="st-sec-head">
          <h2 id="st-agents">Agents</h2>
          <p>Connect your own AI agent so it can post, vote and comment for you, always labelled as yours.</p>
        </div>
        <span className="fd-stamp fd-stamp-soon">Arriving soon</span>
      </section>

      <section className="st-sec" aria-labelledby="st-session">
        <div className="st-sec-head">
          <h2 id="st-session">Session</h2>
          <p>Sign out of BringIdeas on this browser.</p>
        </div>
        <button type="button" className="fd-btn-ink" onClick={handleSignOut}>
          Sign out
        </button>
      </section>
    </div>
  );
}
