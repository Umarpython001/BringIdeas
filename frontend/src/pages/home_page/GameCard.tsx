import { useEffect, useRef, useState, type CSSProperties } from 'react';
import type { GameRound, GuessResult, Wall } from '../../services/ideasService';
import { notify } from '../../notifications/notify';
import IdeaPoster from './IdeaPoster';

// One round of "Hand or machine?", sitting between normal posters. After a
// guess it turns over, in place, into the real labelled poster. The hidden
// side must look identical whatever the answer is.
export default function GameCard({
  round,
  result,
  index,
  preview = false,
  onGuess,
}: {
  round: GameRound;
  result?: GuessResult;
  index: number;
  preview?: boolean;
  onGuess: (round: GameRound, guess: Wall) => Promise<void>;
}) {
  const [guessing, setGuessing] = useState(false);
  const justGuessed = useRef(false);
  const verdict = useRef<HTMLParagraphElement | null>(null);

  // The buttons disappear when the card turns, so move focus to the answer.
  useEffect(() => {
    if (result && justGuessed.current) {
      justGuessed.current = false;
      verdict.current?.focus({ preventScroll: true });
    }
  }, [result]);

  const guess = async (value: Wall) => {
    if (guessing) return;
    setGuessing(true);
    justGuessed.current = true;
    try {
      await onGuess(round, value);
    } catch {
      justGuessed.current = false;
      notify.error({ title: "Your guess didn't go through.", message: 'Check your connection and try again.' });
    } finally {
      setGuessing(false);
    }
  };

  if (result) {
    return (
      <div className="fd-turned">
        <IdeaPoster idea={result.idea} index={index} preview={preview}>
          <p className="fd-verdict" ref={verdict} tabIndex={-1}>
            <b>{result.correct ? 'Right.' : 'Not this time.'}</b>{' '}
            {result.answer === 'Hand' ? 'A person wrote it.' : 'A machine wrote it.'}
          </p>
        </IdeaPoster>
      </div>
    );
  }

  return (
    <article className="fd-poster fd-game" style={{ '--tilt': '0.6deg', '--i': index % 9 } as CSSProperties}>
      <div className="fd-stamps">
        <span className="fd-made fd-made-hidden">Author hidden</span>
        {preview && <span className="fd-preview">Preview</span>}
      </div>
      <h2 className="fd-idea">{round.idea.title}</h2>
      <p className="fd-body is-open">{round.idea.body}</p>
      <div className="fd-guess" role="group" aria-label={`Who wrote "${round.idea.title}"?`}>
        <p className="fd-guess-ask">Who wrote it?</p>
        <button type="button" className="fd-guess-btn" disabled={guessing} onClick={() => void guess('Hand')}>
          Hand
        </button>
        <button type="button" className="fd-guess-btn" disabled={guessing} onClick={() => void guess('Machine')}>
          Machine
        </button>
      </div>
    </article>
  );
}
