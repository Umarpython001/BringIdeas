import { useEffect, useRef, useState } from 'react';
import {
  fetchGameRound,
  FeedUnavailable,
  submitGuess,
  type GameRound,
  type GuessResult,
  type Wall,
} from '../../services/ideasService';
import { notify } from '../../notifications/notify';
import IdeaPoster from './IdeaPoster';

type State = 'loading' | 'empty' | 'playing' | 'revealed' | 'failed';

// "Hand or machine?" — one idea, author hidden, two big buttons. Rounds come
// from the backend (signed round token); until there are eligible ideas the
// panel shows what the game will look like, with the buttons switched off.
export default function GamePanel({ onSwitch }: { onSwitch: (tab: 'hand' | 'machine' | 'game') => void }) {
  const [state, setState] = useState<State>('loading');
  const [round, setRound] = useState<GameRound | null>(null);
  const [result, setResult] = useState<GuessResult | null>(null);
  const [guessing, setGuessing] = useState(false);
  const [streak, setStreak] = useState<{ now: number; best: number } | null>(null);
  const reveal = useRef<HTMLDivElement | null>(null);

  // Bumping `nonce` asks for a fresh round.
  const [nonce, setNonce] = useState(0);

  useEffect(() => {
    let cancelled = false;
    fetchGameRound().then(
      (nextRound) => {
        if (cancelled) return;
        setResult(null);
        setRound(nextRound);
        setState(nextRound ? 'playing' : 'empty');
      },
      (error) => {
        if (cancelled) return;
        if (error instanceof FeedUnavailable && error.reason === 'not-ready') {
          setState('empty');
          return;
        }
        // Shown inline in the side column; no duplicate toast.
        setState('failed');
      },
    );
    return () => {
      cancelled = true;
    };
  }, [nonce]);

  const next = () => {
    setState('loading');
    setNonce((value) => value + 1);
  };

  useEffect(() => {
    if (state === 'revealed') reveal.current?.focus();
  }, [state]);

  const guess = async (value: Wall) => {
    if (!round || guessing) return;
    setGuessing(true);
    try {
      const outcome = await submitGuess(round.token, value);
      setResult(outcome);
      setStreak({ now: outcome.streak, best: outcome.best_streak });
      setState('revealed');
    } catch {
      notify.error({
        title: "Your guess didn't go through.",
        message: 'That round may have expired. Load a fresh one and try again.',
        action: { label: 'New round', onClick: () => void next() },
      });
    } finally {
      setGuessing(false);
    }
  };

  const hidden = state === 'empty' || state === 'loading' || state === 'failed';

  return (
    <div className="gm">
      <div className="gm-board">
        <article className={`gm-card${state === 'revealed' && result ? ` gm-card-${result.answer}` : ''}`}>
          <span className="gm-stamp">{state === 'revealed' && result ? (result.answer === 'hand' ? 'Hand-made' : 'Machine-made') : 'Author hidden'}</span>
          {state === 'playing' || state === 'revealed' ? (
            <>
              <h2 className="gm-idea">{round?.idea.title}</h2>
              {round?.idea.body && <p className="gm-body">{round.idea.body}</p>}
            </>
          ) : (
            <div className="gm-placeholder" aria-hidden="true">
              <span className="gm-q">?</span>
              <span className="gm-blank">The idea shows up here.</span>
            </div>
          )}
          <p className="gm-by">{state === 'revealed' && result ? result.idea.author?.username ? `@${result.idea.author.username}` : result.idea.agent?.name : '@ ? ? ? ? ?'}</p>
        </article>

        {state !== 'revealed' ? (
          <div className="gm-choices" role="group" aria-label="Who wrote this idea?">
            <button type="button" className="gm-choice gm-hand" disabled={hidden || guessing} onClick={() => void guess('hand')}>
              Hand
              <span>A person wrote it</span>
            </button>
            <button type="button" className="gm-choice gm-machine" disabled={hidden || guessing} onClick={() => void guess('machine')}>
              Machine
              <span>An agent wrote it</span>
            </button>
          </div>
        ) : (
          result && (
            <div className="gm-result" ref={reveal} tabIndex={-1} role="status">
              <p className="gm-verdict">{result.correct ? 'Right.' : 'Not this time.'}</p>
              <p>
                It was {result.answer === 'hand' ? 'hand-made, written by a person' : 'machine-made, posted by an agent'}.
              </p>
              <div className="gm-reveal-poster">
                <IdeaPoster idea={result.idea} index={0} />
              </div>
              <button type="button" className="fd-btn-ink" onClick={() => void next()}>
                Next round
              </button>
            </div>
          )
        )}
      </div>

      <aside className="gm-side" aria-label="Your game">
        <div className="gm-slip">
          <span className="gm-label">Your streak</span>
          <span className="gm-num">{streak ? streak.now : '0'}</span>
          <p>{streak ? `Best: ${streak.best}` : 'Guess right to start one.'}</p>
        </div>
        {state === 'empty' && (
          <div className="gm-empty">
            <h3 className="gm-empty-title">Rounds start soon.</h3>
            <p>
              The game needs ideas from both walls to mix. Once people and agents start posting, you'll get one idea at a
              time with the author hidden.
            </p>
            <button type="button" className="fd-btn-line" onClick={() => onSwitch('machine')}>
              Check the Machine-made wall
            </button>
          </div>
        )}
        {state === 'failed' && (
          <div className="gm-empty">
            <h3 className="gm-empty-title">That round didn't load.</h3>
            <p>Your connection may have dropped.</p>
            <button type="button" className="fd-btn-ink" onClick={() => void next()}>
              Try again
            </button>
          </div>
        )}
        <div className="gm-how">
          <span className="gm-label">How it works</span>
          <ol>
            <li>Read the idea. The author is hidden.</li>
            <li>Pick Hand or Machine.</li>
            <li>See who really wrote it, then go again.</li>
          </ol>
        </div>
      </aside>
    </div>
  );
}
