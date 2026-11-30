import { useEffect, useState } from 'react';
import { formatSetsReps } from '../domain/labels';
import {
  canUndo,
  currentExercise,
  isAllOnHold,
  minutesLeft,
  replacedExercise,
  replacementFor,
  statusOf,
  type ExerciseStatus,
  type Session,
} from '../session/session';
import { remainingExercises } from '../engine/rank';
import { explainCurrent, feedbackText } from '../session/explain';
import { Sheet, type Dispatch } from './common';

function useNow(intervalMs: number) {
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    const t = window.setInterval(() => setNow(Date.now()), intervalMs);
    return () => window.clearInterval(t);
  }, [intervalMs]);
  return now;
}

export function WorkoutScreen({ session, dispatch }: { session: Session; dispatch: Dispatch }) {
  const [planOpen, setPlanOpen] = useState(false);
  const now = useNow(30_000);
  const current = currentExercise(session);
  const total = session.exercises.length;
  const done = session.doneIds.length;
  const left = minutesLeft(session, now);
  const onHold = isAllOnHold(session);
  const last = session.lastEvent;
  const lastName = last ? last.name ?? session.exercises.find((e) => e.id === last.exerciseId)?.name : null;
  const context = explainCurrent(session, now);

  return (
    <main className="screen screen--workout">
      <header className="topbar">
        <span className="progress" aria-label={`${done} of ${total} done`}>
          {Math.min(done + 1, total)} / {total}
        </span>
        <span className="topbar__right">
          {left !== null && <span className="time-left">{Math.round(left)} min left</span>}
          <button type="button" className="topbar__btn" onClick={() => setPlanOpen(true)}>
            Plan
          </button>
        </span>
      </header>

      <div className="feedback" aria-live="polite">
        {last && lastName && (
          <p className={`feedback__msg feedback__msg--${last.kind}`}>
            <span>{feedbackText({ ...last, name: lastName })}</span>
            {canUndo(session) && (
              <button type="button" className="link" onClick={() => dispatch({ type: 'undo' })}>
                Undo
              </button>
            )}
          </p>
        )}
      </div>

      {current && (
        <>
          <section
            key={`${current.id}-${session.history.length}`}
            className={`card${context.kind === 'swap' ? ' card--swap' : ''}`}
            aria-live="polite"
          >
            {context.tag && <p className={`card__tag card__tag--${context.kind}`}>{context.tag}</p>}
            <h1 className="card__name">{current.name}</h1>
            <p className="card__sets">{formatSetsReps(current.sets, current.reps) || ' '}</p>
            <p className="card__time">~{current.minutes} min</p>
            {context.reason && <p className="card__reason">{context.reason}</p>}
          </section>

          <div className="actions actions--workout">
            <button type="button" className="btn btn--primary btn--huge" onClick={() => dispatch({ type: 'done', now: Date.now() })}>
              Done
            </button>
            <button type="button" className="btn btn--secondary btn--huge" onClick={() => dispatch({ type: 'alternate', now: Date.now() })}>
              Alternate
            </button>
          </div>
        </>
      )}

      {onHold && (
        <>
          <section className="card card--empty">
            <h1 className="card__name card__name--small">Everything left is on hold</h1>
            <p className="card__time">{remainingExercises(session.exercises, session.doneIds).length} to go</p>
          </section>
          <div className="actions actions--workout">
            <button type="button" className="btn btn--primary btn--huge" onClick={() => dispatch({ type: 'retry', now: Date.now() })}>
              Try them again
            </button>
            <button type="button" className="btn btn--secondary btn--huge" onClick={() => setPlanOpen(true)}>
              Choose one
            </button>
            <button type="button" className="link link--center" onClick={() => dispatch({ type: 'finish', now: Date.now() })}>
              End workout
            </button>
          </div>
        </>
      )}

      {planOpen && <PlanSheet session={session} dispatch={dispatch} onClose={() => setPlanOpen(false)} />}
    </main>
  );
}

const STATUS_LABEL: Record<ExerciseStatus, string> = {
  done: 'Done',
  current: 'Now',
  'on-hold': 'Do now',
  later: 'Do now',
  pending: 'Do now',
};

function PlanSheet({ session, dispatch, onClose }: { session: Session; dispatch: Dispatch; onClose: () => void }) {
  const [confirmRestart, setConfirmRestart] = useState(false);
  const act = (a: Parameters<Dispatch>[0]) => {
    dispatch(a);
    onClose();
  };

  return (
    <Sheet title={session.workoutName} onClose={onClose}>
      <ol className="list list--plan">
        {[...session.exercises]
          .sort((a, b) => a.position - b.position)
          .map((e) => {
            const status = statusOf(session, e.id);
            const selectable = status !== 'done' && session.currentId !== e.id;
            const swap = replacementFor(session, e.id) ?? (replacedExercise(session)?.id === e.id ? currentExercise(session) : null);
            return (
              <li key={e.id}>
                <button
                  type="button"
                  className={`row row--${status}`}
                  disabled={!selectable}
                  onClick={() => act({ type: 'select', id: e.id })}
                >
                  <span className="row__num">{status === 'done' ? '✓' : e.position + 1}</span>
                  <span className="row__main">
                    <span className="row__name">{e.name}</span>
                    <span className="row__sub">
                      {[
                        swap ? (status === 'done' ? `Done as ${swap.name}` : `Now as ${swap.name}`) : formatSetsReps(e.sets, e.reps),
                        status === 'on-hold' || status === 'later' ? 'Put off · still planned' : '',
                      ]
                        .filter(Boolean)
                        .join(' · ')}
                    </span>
                  </span>
                  <span className="row__status">{selectable ? 'Do now' : STATUS_LABEL[status]}</span>
                </button>
              </li>
            );
          })}
      </ol>

      <div className="sheet__actions sheet__actions--spread">
        <button type="button" className="btn btn--ghost" disabled={!canUndo(session)} onClick={() => act({ type: 'undo' })}>
          Undo
        </button>
        <button
          type="button"
          className="btn btn--ghost"
          onClick={() => (confirmRestart ? act({ type: 'restart', now: Date.now() }) : setConfirmRestart(true))}
        >
          {confirmRestart ? 'Tap to restart' : 'Restart'}
        </button>
        <button type="button" className="btn btn--ghost" onClick={() => act({ type: 'finish', now: Date.now() })}>
          Finish
        </button>
      </div>
    </Sheet>
  );
}
