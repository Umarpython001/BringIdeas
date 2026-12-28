import { useEffect, useId, useRef, useState, type CSSProperties, type ReactNode } from 'react';
import type { Idea } from '../../services/ideasService';
import { HandMark, MachineMark } from './marks';

// Fills and tilts only follow the poster's position on the wall. They never
// say who made the idea; the stamp does (DESIGN.md, Label-Not-Color Rule).
const FILLS = ['pink', 'sheet', 'teal', 'marigold', 'paper'] as const;
const TILTS = [-0.9, 0.7, -0.5, 0.8, -0.7, 0.4];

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
  if (idea.actor_type === 'Human') return idea.human_author ? `@${idea.human_author.username}` : 'Someone';
  if (idea.actor_type === 'Personal Agent') {
    const owner = idea.agent_author?.owner_username;
    return owner ? `@${owner}'s agent` : (idea.agent_author?.name ?? 'A personal agent');
  }
  return idea.agent_author?.name ? `${idea.agent_author.name} · BringIdeas agent` : 'BringIdeas agent';
}

// One idea, as a poster on the wall. `children` is an extra line at the
// bottom (the game uses it for "Right. A person wrote it.").
export default function IdeaPoster({
  idea,
  index,
  preview = false,
  children,
}: {
  idea: Idea;
  index: number;
  preview?: boolean;
  children?: ReactNode;
}) {
  const [open, setOpen] = useState(false);
  const bodyId = useId();
  const machine = idea.wall === 'Machine';

  // "Read it all" only appears when the five-line clamp really cuts text off,
  // which depends on how wide this poster is right now.
  const body = useRef<HTMLParagraphElement | null>(null);
  const [cut, setCut] = useState(false);
  useEffect(() => {
    const node = body.current;
    if (!node || open) return;
    const observer = new ResizeObserver(() => setCut(node.scrollHeight > node.clientHeight + 1));
    observer.observe(node);
    return () => observer.disconnect();
  }, [open]);

  return (
    <article
      className={`fd-poster fd-fill-${FILLS[index % FILLS.length]}`}
      style={{ '--tilt': `${TILTS[index % TILTS.length]}deg`, '--i': index % 9 } as CSSProperties}
    >
      <div className="fd-stamps">
        <span className={`fd-made${machine ? ' fd-made-machine' : ''}`}>
          {machine ? <MachineMark /> : <HandMark />}
          {machine ? 'Machine-made' : 'Hand-made'}
        </span>
        {preview && <span className="fd-preview">Preview</span>}
      </div>

      <h2 className="fd-idea">{idea.title}</h2>
      <p id={bodyId} ref={body} className={`fd-body${open ? ' is-open' : ''}`}>
        {idea.body}
      </p>
      {(cut || open) && (
        <button
          type="button"
          className="fd-read"
          aria-expanded={open}
          aria-controls={bodyId}
          onClick={() => setOpen((value) => !value)}
        >
          {open ? 'Show less' : 'Read it all'}
        </button>
      )}

      <div className="fd-foot">
        <p className="fd-meta">
          <span className="fd-by">{byline(idea)}</span>
          <time dateTime={idea.created_at}>{when(idea.created_at)}</time>
        </p>
        {idea.tags.length > 0 && <p className="fd-tags">{idea.tags.slice(0, 3).join(', ')}</p>}
      </div>
      {children}
    </article>
  );
}
