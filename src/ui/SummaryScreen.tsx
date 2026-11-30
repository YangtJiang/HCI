import { canUndo, replacementFor, type Session } from '../session/session';
import type { Dispatch } from './common';
import { pick } from '../i18n';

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
        <h1 className="title">{all ? pick('Workout complete', '训练完成') : pick('Workout ended', '训练结束')}</h1>
        <p className="meta">
          {pick(`${done.size} of ${total} exercises`, `完成 ${done.size}/${total} 个动作`)}{minutes ? pick(` · ${minutes} min`, ` · ${minutes} 分钟`) : ''}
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
                {swap && <span className="row__sub">{pick(`Counted as ${e.name}`, `算作${e.name}`)}</span>}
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
          {pick('Do it again', '再练一次')}
        </button>
        <button type="button" className="btn btn--secondary" onClick={() => dispatch({ type: 'newWorkout' })}>
          {pick('New workout', '新训练')}
        </button>
        {canUndo(session) && (
          <button type="button" className="link link--center" onClick={() => dispatch({ type: 'undo' })}>
            {pick('Undo last', '撤销上一步')}
          </button>
        )}
      </div>
    </main>
  );
}
