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
import { pick } from '../i18n';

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
        <span className="progress" aria-label={pick(`${done} of ${total} done`, `已完成 ${done}/${total}`)}>
          {Math.min(done + 1, total)} / {total}
        </span>
        <span className="topbar__right">
          {left !== null && <span className="time-left">{pick(`${Math.round(left)} min left`, `剩 ${Math.round(left)} 分钟`)}</span>}
          <button type="button" className="topbar__btn" onClick={() => setPlanOpen(true)}>
            {pick('Plan', '计划')}
          </button>
        </span>
      </header>

      <div className="feedback" aria-live="polite">
        {last && lastName && (
          <p className={`feedback__msg feedback__msg--${last.kind}`}>
            <span>{feedbackText({ ...last, name: lastName })}</span>
            {canUndo(session) && (
              <button type="button" className="link" onClick={() => dispatch({ type: 'undo' })}>
                {pick('Undo', '撤销')}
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
            <p className="card__time">{pick(`~${current.minutes} min`, `约 ${current.minutes} 分钟`)}</p>
            {context.reason && <p className="card__reason">{context.reason}</p>}
          </section>

          <div className="actions actions--workout">
            <button type="button" className="btn btn--primary btn--huge" onClick={() => dispatch({ type: 'done', now: Date.now() })}>
              {pick('Done', '完成')}
            </button>
            <button type="button" className="btn btn--secondary btn--huge" onClick={() => dispatch({ type: 'alternate', now: Date.now() })}>
              {pick('Alternate', '换一个')}
            </button>
          </div>
        </>
      )}

      {onHold && (
        <>
          <section className="card card--empty">
            <h1 className="card__name card__name--small">{pick('Everything left is on hold', '剩下的都推后了')}</h1>
            <p className="card__time">{pick(`${remainingExercises(session.exercises, session.doneIds).length} to go`, `还剩 ${remainingExercises(session.exercises, session.doneIds).length} 个`)}</p>
          </section>
          <div className="actions actions--workout">
            <button type="button" className="btn btn--primary btn--huge" onClick={() => dispatch({ type: 'retry', now: Date.now() })}>
              {pick('Try them again', '再试一次')}
            </button>
            <button type="button" className="btn btn--secondary btn--huge" onClick={() => setPlanOpen(true)}>
              {pick('Choose one', '自己选')}
            </button>
            <button type="button" className="link link--center" onClick={() => dispatch({ type: 'finish', now: Date.now() })}>
              {pick('End workout', '结束训练')}
            </button>
          </div>
        </>
      )}

      {planOpen && <PlanSheet session={session} dispatch={dispatch} onClose={() => setPlanOpen(false)} />}
    </main>
  );
}

const STATUS_LABEL: Record<ExerciseStatus, string> = {
  done: pick('Done', '已完成'),
  current: pick('Now', '当前'),
  'on-hold': pick('Do now', '现在做'),
  later: pick('Do now', '现在做'),
  pending: pick('Do now', '现在做'),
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
                        swap ? (status === 'done' ? pick(`Done as ${swap.name}`, `已用${swap.name}完成`) : pick(`Now as ${swap.name}`, `正在用${swap.name}代替`)) : formatSetsReps(e.sets, e.reps),
                        status === 'on-hold' || status === 'later' ? pick('Put off · still planned', '已推后 · 仍在计划中') : '',
                      ]
                        .filter(Boolean)
                        .join(' · ')}
                    </span>
                  </span>
                  <span className="row__status">{selectable ? pick('Do now', '现在做') : STATUS_LABEL[status]}</span>
                </button>
              </li>
            );
          })}
      </ol>

      <div className="sheet__actions sheet__actions--spread">
        <button type="button" className="btn btn--ghost" disabled={!canUndo(session)} onClick={() => act({ type: 'undo' })}>
          {pick('Undo', '撤销')}
        </button>
        <button
          type="button"
          className="btn btn--ghost"
          onClick={() => (confirmRestart ? act({ type: 'restart', now: Date.now() }) : setConfirmRestart(true))}
        >
          {confirmRestart ? pick('Tap to restart', '再点一次重新开始') : pick('Restart', '重新开始')}
        </button>
        <button type="button" className="btn btn--ghost" onClick={() => act({ type: 'finish', now: Date.now() })}>
          {pick('Finish', '结束')}
        </button>
      </div>
    </Sheet>
  );
}
