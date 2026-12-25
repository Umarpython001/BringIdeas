import { Link } from 'react-router';
import './feed.css';

// An empty spot on the wall with the person's name already on it. Shown on a
// first visit, on an empty wall, and on a profile with no ideas yet.
export default function ReservedSpot({ username }: { username: string }) {
  return (
    <article className="fd-spot">
      <span className="fd-tape" aria-hidden="true" />
      <h2 className="fd-spot-title">This spot is yours.</h2>
      <p className="fd-spot-body">Your first idea hangs here, with your name on it.</p>
      <div className="fd-foot">
        <p className="fd-meta">
          <span className="fd-by">@{username}</span>
          <Link className="fd-spot-link" to="/new-idea">Post an idea</Link>
        </p>
      </div>
    </article>
  );
}
