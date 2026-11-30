import { useMemo, useState } from 'react';
import { decisionCount } from '../engine/preferences';
import { DEMO_WORKOUTS } from '../domain/demos';
import { parseWorkout } from '../domain/parse';
import type { AppState } from '../state/app';
import type { Dispatch } from './common';

export function SetupScreen({ state, dispatch }: { state: AppState; dispatch: Dispatch }) {
  const empty = state.draftText.trim().length === 0;
  const count = useMemo(() => parseWorkout(state.draftText).exercises.length, [state.draftText]);
  const recent = state.templates.slice(0, 4);
  const learned = decisionCount(state.swapPrefs);
  const [confirmReset, setConfirmReset] = useState(false);

  return (
    <main className="screen">
      <h1 className="title">What's your workout?</h1>

      <form
        className="stack"
        onSubmit={(e) => {
          e.preventDefault();
          dispatch({ type: 'parse', now: Date.now() });
        }}
      >
        <textarea
          className="workout-input"
          value={state.draftText}
          onChange={(e) => dispatch({ type: 'setText', text: e.target.value })}
          placeholder={'Bench Press 3x8\nIncline Dumbbell Press 3x10\nShoulder Press 3x10\n…'}
          aria-label="Planned workout, one exercise per line"
          rows={8}
          autoFocus={empty}
          spellCheck={false}
        />

        <div className="chips" aria-label="Examples">
          <span className="chips__label">Try</span>
          {DEMO_WORKOUTS.map((d) => (
            <button key={d.id} type="button" className="chip" onClick={() => dispatch({ type: 'setText', text: d.text })}>
              {d.label}
            </button>
          ))}
        </div>

        {recent.length > 0 && (
          <div className="chips" aria-label="Recent workouts">
            <span className="chips__label">Recent</span>
            {recent.map((t) => (
              <button key={t.id} type="button" className="chip" onClick={() => dispatch({ type: 'openTemplate', id: t.id })}>
                {t.name}
              </button>
            ))}
          </div>
        )}

        <div className="actions">
          {!empty && count === 0 && <p className="hint">Add one exercise per line</p>}
          <button type="submit" className="btn btn--primary" disabled={count === 0}>
            Continue
          </button>
        </div>
      </form>

      {learned > 0 && (
        <p className="footnote">
          Swap suggestions learn from your choices ({learned} so far).{' '}
          <button
            type="button"
            className="link"
            onClick={() => (confirmReset ? (dispatch({ type: 'resetLearning' }), setConfirmReset(false)) : setConfirmReset(true))}
          >
            {confirmReset ? 'Tap again to forget' : 'Reset'}
          </button>
        </p>
      )}
    </main>
  );
}
