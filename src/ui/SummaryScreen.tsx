import { canUndo, replacementFor, type Session } from '../session/session';
import type { Dispatch } from './common';

export function SummaryScreen({ session, dispatch }: { session: Session; dispatch: Dispatch }) {
  const done = new Set(session.doneIds);
  const total = session.exercises.length;
  const minutes = session.finishedAt ? Math.max(1, Math.round((session.finishedAt - session.startedAt) / 60000)) : null;
  const all = done.size === total;

  return (
    <main className="screen">
      <div className="summary">
        <p className="summary__check" aria-hidden>
          {all ? '✓' : '–'}
        </p>
        <h1 className="title">{all ? 'Workout complete' : 'Workout ended'}</h1>
        <p className="meta">
          {done.size} of {total} exercises{minutes ? ` · ${minutes} min` : ''}
        </p>
      </div>

      <ol className="list">
        {session.doneIds.map((id) => {
          const e = session.exercises.find((x) => x.id === id);
          const swap = replacementFor(session, id);
          return e ? (
            <li key={id} className="row row--static">
              <span className="row__num">✓</span>
              <span className="row__main">
                <span className="row__name">{swap ? swap.name : e.name}</span>
                {swap && <span className="row__sub">Counted as {e.name}</span>}
              </span>
            </li>
          ) : null;
        })}
        {session.exercises
          .filter((e) => !done.has(e.id))
          .map((e) => (
            <li key={e.id} className="row row--static row--skipped">
              <span className="row__num">–</span>
              <span className="row__main">
                <span className="row__name">{e.name}</span>
              </span>
            </li>
          ))}
      </ol>

      <div className="actions actions--sticky">
        <button type="button" className="btn btn--primary" onClick={() => dispatch({ type: 'restart', now: Date.now() })}>
          Do it again
        </button>
        <button type="button" className="btn btn--secondary" onClick={() => dispatch({ type: 'newWorkout' })}>
          New workout
        </button>
        {canUndo(session) && (
          <button type="button" className="link link--center" onClick={() => dispatch({ type: 'undo' })}>
            Undo last
          </button>
        )}
      </div>
    </main>
  );
}
