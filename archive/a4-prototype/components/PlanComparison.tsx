import type { AdaptedPlan } from '../logic/recommend';
import type { Exercise } from '../logic/types';

interface Props {
  routine: Exercise[];
  plan: AdaptedPlan;
  blockedId: string;
  minutesRemaining: number;
  accepted: boolean;
}

export function PlanComparison({ routine, plan, blockedId, minutesRemaining, accepted }: Props) {
  const originalLeft = routine.filter((e) => !e.completed).reduce((sum, e) => sum + e.minutes, 0);
  const over = originalLeft - minutesRemaining;
  let position = 0;

  return (
    <section className="compare" aria-label="Original order compared with adjusted plan">
      <div className="compare__col">
        <p className="label">Original order</p>
        <ol className="list">
          {routine.map((e) => (
            <li key={e.id} className={`row${e.completed ? ' row--done' : ''}`}>
              <span className="row__mark">{e.completed ? '✓' : e.order}</span>
              <span className="row__name">
                {e.name}
                {e.id === blockedId && <span className="row__tag row__tag--muted">Can't do now</span>}
              </span>
              <span className="row__time">{e.minutes} min</span>
            </li>
          ))}
        </ol>
        <p className="compare__total">
          {originalLeft} min left to do{over > 0 && <strong> · {over} min over</strong>}
        </p>
      </div>

      <div className="compare__col">
        <p className="label">Adjusted plan</p>
        <ol className="list">
          {plan.rows.map((r) => {
            if (r.state === 'dropped') {
              return (
                <li key={r.id} className="row row--dropped">
                  <span className="row__mark">–</span>
                  <span className="row__name">{r.name}</span>
                  <span className="row__time">no time</span>
                </li>
              );
            }
            position += 1;
            return (
              <li key={r.id} className={`row row--${r.state}`}>
                <span className="row__mark">{r.state === 'done' ? '✓' : position}</span>
                <span className="row__name">
                  {r.name}
                  {r.state === 'next' && <span className="row__tag">{accepted ? 'Up next' : 'Next'}</span>}
                  {r.note && <span className="row__was">{r.note}</span>}
                  {r.order !== position && <span className="row__was">was {r.order}</span>}
                </span>
                <span className="row__time">{r.minutes} min</span>
              </li>
            );
          })}
        </ol>
        <p className="compare__total">
          {plan.minutesUsed} min left to do · <strong>fits in {minutesRemaining}</strong>
        </p>
      </div>
    </section>
  );
}
