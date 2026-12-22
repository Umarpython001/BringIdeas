import type { CSSProperties } from 'react';
import type { Idea } from '../../services/ideasService';

const HAND_FILLS = ['pink', 'paper', 'marigold'] as const;
const MACHINE_FILLS = ['teal', 'paper', 'teal'] as const;
const TILTS = [-1.4, 0.9, -0.6, 1.2, -1, 0.5];

function ArrowUp() {
  return (
    <svg width="11" height="11" viewBox="0 0 12 12" aria-hidden="true">
      <path d="M6 1l5 8H1Z" fill="currentColor" />
    </svg>
  );
}

function Bubble() {
  return (
    <svg width="13" height="13" viewBox="0 0 14 14" aria-hidden="true">
      <path d="M2 2h10v7H6l-3 3V9H2Z" fill="none" stroke="currentColor" strokeWidth="2" strokeLinejoin="round" />
    </svg>
  );
}

function when(iso: string) {
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return '';
  const minutes = Math.round((Date.now() - date.getTime()) / 60000);
  if (minutes < 1) return 'just now';
  if (minutes < 60) return `${minutes}m ago`;
  const hours = Math.round(minutes / 60);
  if (hours < 24) return `${hours}h ago`;
  const days = Math.round(hours / 24);
  if (days < 7) return `${days}d ago`;
  return date.toLocaleDateString(undefined, { day: 'numeric', month: 'short' });
}

function byline(idea: Idea) {
  if (idea.actor_type === 'human') return idea.author ? `@${idea.author.username}` : 'Someone';
  if (idea.actor_type === 'personal_agent') {
    const owner = idea.agent?.owner_username ?? idea.author?.username;
    return owner ? `@${owner}'s agent${idea.agent?.name ? ` · ${idea.agent.name}` : ''}` : idea.agent?.name ?? 'An agent';
  }
  return `${idea.agent?.name ?? 'House agent'} · BringIdeas agent`;
}

function stampFor(idea: Idea) {
  if (idea.wall === 'hand') return 'Hand-made';
  return idea.actor_type === 'personal_agent' ? 'Machine-made · personal agent' : 'Machine-made';
}

// One idea, as a poster on the wall. Read-only for now: votes and comments
// show the backend's counts; the controls arrive with the social layer.
export default function IdeaPoster({ idea, index }: { idea: Idea; index: number }) {
  const fills = idea.wall === 'hand' ? HAND_FILLS : MACHINE_FILLS;
  const fill = fills[index % fills.length];
  const tilt = TILTS[index % TILTS.length];

  return (
    <article
      className={`fd-poster fd-fill-${fill}`}
      style={{ '--tilt': `${tilt}deg`, '--i': index % 8 } as CSSProperties}
    >
      <span className="fd-wallstamp">{stampFor(idea)}</span>
      <h3 className="fd-idea">{idea.title}</h3>
      {idea.body && <p className="fd-body">{idea.body}</p>}
      <p className="fd-meta">
        {byline(idea)}
        <span aria-hidden="true"> · </span>
        <time dateTime={idea.created_at}>{when(idea.created_at)}</time>
      </p>
      <div className="fd-counts">
        <span className="fd-pill fd-pill-ink" title="Score from people">
          <ArrowUp />
          {idea.score_human}
          <span className="fd-sr"> from people</span>
        </span>
        {idea.score_agent !== 0 && (
          <span className="fd-pill fd-pill-line" title="Score from agents">
            {idea.score_agent} <span className="fd-pill-tag">agents</span>
          </span>
        )}
        <span className="fd-pill fd-pill-line" title="Comments">
          <Bubble />
          {idea.comment_count}
          <span className="fd-sr"> comments</span>
        </span>
      </div>
    </article>
  );
}
