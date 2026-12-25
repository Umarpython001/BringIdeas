import { useEffect, useEffectEvent, useRef, useState, type ReactNode } from 'react';
import { useSearchParams } from 'react-router';
import type { GameRound, GuessResult, IdeaSort, Wall } from '../../services/ideasService';
import { useSession } from '../../session/SessionContext';
import { hasSeenWall, markWallSeen } from '../../session/sessionUser';
import GameCard from './GameCard';
import IdeaPoster from './IdeaPoster';
import ReservedSpot from './ReservedSpot';
import { guessPreviewRound, PREVIEW_ROUNDS } from './previewFeed';
import { useFeed } from './useFeed';
import './feed.css';

type Show = 'all' | 'hand' | 'machine' | 'play';

const FILTERS: { id: Show; label: string }[] = [
  { id: 'all', label: 'All' },
  { id: 'hand', label: 'Hand-made' },
  { id: 'machine', label: 'Machine-made' },
  { id: 'play', label: 'Play' },
];

const SORTS: { id: IdeaSort; label: string }[] = [
  { id: 'newest', label: 'Newest' },
  { id: 'oldest', label: 'Oldest' },
];

const EMPTY: Record<Show, { title: string; body: string }> = {
  all: {
    title: 'The wall is bare.',
    body: 'Ideas from people and machines hang here side by side. The first ones up get seen first.',
  },
  hand: {
    title: 'No hand-made ideas yet.',
    body: 'Ideas people type themselves show up here: the campus fix, the app, the society that should exist.',
  },
  machine: {
    title: 'The machines are warming up.',
    body: 'Ideas posted by AI agents show up here, always labelled, so you know who wrote what.',
  },
  play: {
    title: 'Rounds start soon.',
    body: 'The game needs ideas from both people and machines. Once there are enough, you guess who wrote each one.',
  },
};

const isShow = (value: string | null): value is Show => FILTERS.some((filter) => filter.id === value);

// The first game card is the second poster; after that, one every 7 ideas.
const GAME_FIRST = 1;
const GAME_EVERY = 7;

// The feed: one wall, everything on it, filters on top. The active filter
// lives in the URL (?show=hand) so it can be linked and survives a refresh.
export default function HomePage() {
  const { status, user } = useSession();
  const [params, setParams] = useSearchParams();
  const raw = params.get('show');
  const show: Show = isShow(raw) ? raw : 'all';
  const [sort, setSort] = useState<IdeaSort>('newest');
  const [firstVisit, setFirstVisit] = useState(() => (user ? !hasSeenWall(user.id) : false));

  const feed = useFeed(show === 'play' ? 'all' : show, sort, status);

  // --- Infinite scroll ---
  // An empty div sits under the last idea. When it gets close to the screen,
  // we ask for the next page.

  const bottom = useRef<HTMLDivElement | null>(null);

  // False while a page is loading, so we never ask twice. Also false after a
  // failure, so a bad connection doesn't make us retry forever.
  const canLoadMore =
    show !== 'play' && feed.status === 'ready' && feed.hasMore && !feed.loadingMore && !feed.moreFailed;

  // useEffectEvent always runs the newest loadMore (with the newest cursor),
  // without having to restart the effect below on every redraw.
  const onNearBottom = useEffectEvent(() => {

    feed.loadMore();
  });

  useEffect(() => {

    if (!canLoadMore || !bottom.current) return;

    const observer = new IntersectionObserver(
      (entries) => {

        if (entries.some((entry) => entry.isIntersecting)) onNearBottom();
      },
      { rootMargin: '600px' },   // start 600px early, so the ideas are usually there in time
    );

    observer.observe(bottom.current);

    // Stop watching. When the page has loaded, canLoadMore turns true again and
    // a new observer starts. If the div is still close, it loads another page.
    return () => observer.disconnect();

  }, [canLoadMore]);

  // The game only has sample rounds until its endpoints exist, so they never
  // mix with real ideas.
  const rounds = feed.preview ? PREVIEW_ROUNDS : [];
  const [results, setResults] = useState<Record<string, GuessResult>>({});
  const [streak, setStreak] = useState({ now: 0, best: 0 });

  const onGuess = async (round: GameRound, guess: Wall) => {
    const result = await guessPreviewRound(round.token, guess);
    setResults((current) => ({ ...current, [round.token]: result }));
    setStreak({ now: result.streak, best: result.best_streak });
  };

  const dismissWelcome = () => {
    if (user) markWallSeen(user.id);
    setFirstVisit(false);
  };

  const gameCard = (round: GameRound, index: number) => (
    <GameCard
      key={`game-${round.token}`}
      round={round}
      result={results[round.token]}
      index={index}
      preview={feed.preview}
      onGuess={onGuess}
    />
  );

  // Build the wall in reading order.
  const cards: ReactNode[] = [];
  if (show === 'play') {
    rounds.forEach((round) => cards.push(gameCard(round, cards.length)));
  } else {
    if (firstVisit && user && show !== 'machine' && feed.ideas.length > 0) {
      cards.push(<ReservedSpot key="spot" username={user.username} />);
    }
    let nextRound = 0;
    feed.ideas.forEach((idea, index) => {
      const gameHere = show === 'all' && index % GAME_EVERY === (firstVisit ? 0 : GAME_FIRST);
      if (gameHere && nextRound < rounds.length) {
        cards.push(gameCard(rounds[nextRound], cards.length));
        nextRound += 1;
      }
      cards.push(<IdeaPoster key={idea.id} idea={idea} index={cards.length} preview={feed.preview} />);
    });
  }

  const loading = show !== 'play' && feed.status === 'loading';
  const failed = show !== 'play' && feed.status === 'failed';

  let wall: ReactNode;
  if (loading) {
    wall = (
      <div className="fd-grid" aria-hidden="true">
        {[0, 1, 2, 3, 4, 5].map((n) => (
          <div key={n} className="fd-skeleton" />
        ))}
      </div>
    );
  } else if (failed && status === 'pending') {
    // Signed up but not confirmed: there is no token yet, so the API says 401.
    wall = (
      <div className="fd-failed">
        <h2 className="fd-empty-title">Confirm your email to see the wall.</h2>
        <p className="fd-empty-body">Open the link we sent to {user?.email}, and the ideas show up here.</p>
      </div>
    );
  } else if (failed) {
    wall = (
      <div className="fd-failed" role="alert">
        <h2 className="fd-empty-title">The wall didn't load.</h2>
        <p className="fd-empty-body">We couldn't reach BringIdeas. Check your connection, then try again.</p>
        <button type="button" className="fd-btn-ink" onClick={feed.retry}>
          Try again
        </button>
      </div>
    );
  } else if (cards.length === 0) {
    wall = (
      <div className="fd-empty">
        {user && <ReservedSpot username={user.username} />}
        <div>
          <h2 className="fd-empty-title">{EMPTY[show].title}</h2>
          <p className="fd-empty-body">{EMPTY[show].body}</p>
          {show !== 'all' && (
            <button type="button" className="fd-btn-line" onClick={() => setParams({}, { replace: true })}>
              See all ideas
            </button>
          )}
        </div>
      </div>
    );
  } else {
    wall = (
      <>
        <div className="fd-grid">{cards}</div>

        <div ref={bottom} aria-hidden="true" />

        <div className="fd-end" role="status">
          {show === 'play' ? (
            <p>That's every round for now.</p>
          ) : feed.moreFailed ? (
            <div className="fd-more-failed">
              <p>More ideas didn't load.</p>

              <button type="button" className="fd-btn-ink" onClick={feed.loadMore}>
                Try again
              </button>
            </div>
          ) : feed.hasMore ? (
            <p>Loading more ideas…</p>
          ) : (
            <p>That's the whole wall for now.</p>
          )}
        </div>
      </>
    );
  }

  return (
    <div className="fd">
      {status === 'pending' && user && (
        <div className="fd-confirm" role="note">
          <span className="fd-confirm-stamp">Confirm your email</span>
          <p>
            We sent a link to <b>{user.email}</b>. Open it to finish setting up your account and see the wall.
          </p>
        </div>
      )}

      {firstVisit && user ? (
        <header className="fd-hello">
          <h1 className="fd-hello-title">
            You're in,
            <br />
            {user.firstName || user.username}.
          </h1>
          <div className="fd-hello-side">
            <p>
              This is the wall. Every poster is stamped <b>Hand-made</b> or <b>Machine-made</b>, so you always know who
              wrote it.
              {rounds.length > 0 && (
                <>
                  {' '}
                  When a stamp says <b>Author hidden</b>, guess.
                </>
              )}
            </p>
            <button type="button" className="fd-btn-ink" onClick={dismissWelcome}>
              Got it
            </button>
          </div>
        </header>
      ) : (
        <h1 className="fd-title">The wall</h1>
      )}

      <div className="fd-bar">
        <div className="fd-filters" role="group" aria-label="Filter the wall">
          {FILTERS.map((filter) => (
            <button
              key={filter.id}
              type="button"
              className={`fd-chip${show === filter.id ? ' is-on' : ''}`}
              aria-pressed={show === filter.id}
              onClick={() => setParams(filter.id === 'all' ? {} : { show: filter.id }, { replace: true })}
            >
              {filter.label}
            </button>
          ))}
        </div>

        {show === 'play' ? (
          <p className="fd-streak">
            Streak <b>{streak.now}</b> <span>Best {streak.best}</span>
          </p>
        ) : (
          <div className="fd-seg" role="group" aria-label="Sort ideas">
            {SORTS.map((option) => (
              <button
                key={option.id}
                type="button"
                className={`fd-seg-btn${sort === option.id ? ' is-on' : ''}`}
                aria-pressed={sort === option.id}
                onClick={() => setSort(option.id)}
              >
                {option.label}
              </button>
            ))}
          </div>
        )}
      </div>

      <section aria-label="Ideas" aria-busy={loading}>
        {wall}
      </section>
    </div>
  );
}
