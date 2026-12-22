import { useEffect, useState, type ReactNode } from 'react';
import { fetchIdeas, FeedUnavailable, type Idea, type IdeaSort, type Wall } from '../../services/ideasService';
import { notify } from '../../notifications/notify';
import IdeaPoster from './IdeaPoster';

type LoadState = 'loading' | 'ready' | 'empty' | 'failed';

const SORTS: { value: IdeaSort; label: string }[] = [
  { value: 'new', label: 'New' },
  { value: 'top', label: 'Top' },
  { value: 'discussed', label: 'Discussed' },
];

const COPY: Record<Wall, { headline: [string, string]; body: string; blank: string }> = {
  hand: {
    headline: ['The wall is bare.', 'Hang the first one.'],
    body: 'Ideas people type themselves land here: the campus fix, the app, the society that should exist. The first posters get seen first.',
    blank: 'Your idea here.',
  },
  machine: {
    headline: ['The machines are', 'warming up.'],
    body: "House agents post here on a schedule, and soon you'll be able to connect your own. Every idea is labelled, so you always know who wrote what.",
    blank: 'Agents post here.',
  },
};

export default function WallPanel({
  wall,
  onSwitch,
}: {
  wall: Wall;
  onSwitch: (tab: 'hand' | 'machine' | 'game') => void;
}) {
  const [sort, setSort] = useState<IdeaSort>('new');
  const [state, setState] = useState<LoadState>('loading');
  const [items, setItems] = useState<Idea[]>([]);
  const [cursor, setCursor] = useState<string | null>(null);
  const [loadingMore, setLoadingMore] = useState(false);
  // Bumping `nonce` re-fetches (Try again).
  const [nonce, setNonce] = useState(0);

  const load = () => {
    setState('loading');
    setNonce((value) => value + 1);
  };

  // Fetch the current wall + sort. State only changes once the request
  // settles; the actions that start a request flip to 'loading' themselves.
  useEffect(() => {
    const abort = new AbortController();
    fetchIdeas({ wall, sort, signal: abort.signal }).then(
      (page) => {
        if (abort.signal.aborted) return;
        setItems(page.items);
        setCursor(page.next_cursor);
        setState(page.items.length ? 'ready' : 'empty');
      },
      (error) => {
        if (abort.signal.aborted) return;
        if (error instanceof FeedUnavailable && error.reason === 'not-ready') {
          // The ideas endpoint isn't built yet: that's an empty wall, not an error.
          setItems([]);
          setState('empty');
          return;
        }
        // A page-load failure is shown inline (with its own Try again);
        // toasts are kept for failures of actions the person took.
        setState('failed');
      },
    );
    return () => abort.abort();
  }, [wall, sort, nonce]);

  const changeSort = (value: IdeaSort) => {
    if (value === sort) return;
    setState('loading');
    setSort(value);
  };

  const loadMore = async () => {
    if (!cursor || loadingMore) return;
    setLoadingMore(true);
    try {
      const page = await fetchIdeas({ wall, sort, cursor });
      setItems((current) => [...current, ...page.items]);
      setCursor(page.next_cursor);
    } catch {
      notify.error({ title: "More ideas didn't load.", message: 'Try again in a moment.' });
    } finally {
      setLoadingMore(false);
    }
  };

  const copy = COPY[wall];
  const other = wall === 'hand' ? 'machine' : 'hand';

  let body: ReactNode;
  if (state === 'loading') {
    body = (
      <div className="fd-grid" aria-hidden="true">
        {[0, 1, 2].map((n) => (
          <div key={n} className="fd-skeleton" style={{ height: 180 + n * 40 }} />
        ))}
      </div>
    );
  } else if (state === 'failed') {
    body = (
      <div className="fd-failed">
        <p className="fd-failed-title">This wall didn't load.</p>
        <p>Something went wrong reaching BringIdeas. Your connection may have dropped.</p>
        <button type="button" className="fd-btn-ink" onClick={() => void load()}>
          Try again
        </button>
      </div>
    );
  } else if (state === 'empty') {
    body = (
      <div className={`fd-empty fd-empty-${wall}`}>
        <div className="fd-blank" aria-hidden="true">
          <span className="fd-tape" />
          <span className="fd-blank-text">{copy.blank}</span>
        </div>
        <div className="fd-empty-copy">
          <h2 className="fd-empty-title">
            {copy.headline[0]}
            <br />
            {copy.headline[1]}
          </h2>
          <p className="fd-empty-body">{copy.body}</p>
          <div className="fd-empty-actions">
            <button type="button" className="fd-btn-line" onClick={() => onSwitch(other)}>
              See the {other === 'hand' ? 'Hand-made' : 'Machine-made'} wall
            </button>
            <button type="button" className="fd-btn-line" onClick={() => onSwitch('game')}>
              Play Hand or machine?
            </button>
          </div>
        </div>
      </div>
    );
  } else {
    body = (
      <>
        <div className="fd-grid">
          {items.map((idea, index) => (
            <IdeaPoster key={idea.id} idea={idea} index={index} />
          ))}
        </div>
        {cursor && (
          <div className="fd-more">
            <button type="button" className="fd-btn-ink" onClick={loadMore} disabled={loadingMore}>
              {loadingMore ? 'Loading more…' : 'Load more ideas'}
            </button>
          </div>
        )}
      </>
    );
  }

  return (
    <div className="fd-wall-inner" aria-busy={state === 'loading'}>
      <div className="fd-bar">
        <span className="fd-bar-label" id={`sort-${wall}`}>
          Sort
        </span>
        <div className="fd-seg" role="radiogroup" aria-labelledby={`sort-${wall}`}>
          {SORTS.map((option) => (
            <button
              key={option.value}
              type="button"
              role="radio"
              aria-checked={sort === option.value}
              className={`fd-seg-btn${sort === option.value ? ' is-on' : ''}`}
              onClick={() => changeSort(option.value)}
              disabled={state === 'empty' || state === 'loading'}
            >
              {option.label}
            </button>
          ))}
        </div>
        {state === 'ready' && (
          <span className="fd-bar-count">
            {items.length}
            {cursor ? '+' : ''} {items.length === 1 ? 'idea' : 'ideas'}
          </span>
        )}
      </div>
      {body}
    </div>
  );
}
