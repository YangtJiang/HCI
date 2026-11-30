import type { Priority, Workout } from '../domain/types';
import { TopBar, type Dispatch } from './common';

const LEVELS: { value: Exclude<Priority, null>; label: string }[] = [
  { value: 'high', label: 'High' },
  { value: 'normal', label: 'Normal' },
  { value: 'low', label: 'Low' },
];

/** Quick tap priorities. Unset = neutral; tapping the selected level again clears it. */
export function PriorityScreen({ draft, dispatch }: { draft: Workout; dispatch: Dispatch }) {
  const back = () => dispatch({ type: 'go', screen: 'strategy' });
  return (
    <main className="screen">
      <TopBar onBack={back} />
      <h1 className="title">What matters most today?</h1>

      <ul className="list">
        {draft.exercises.map((e) => (
          <li key={e.id} className="prio-row">
            <span className="prio-row__name">{e.name}</span>
            <div className="segmented segmented--compact" role="radiogroup" aria-label={`${e.name} priority`}>
              {LEVELS.map((l) => {
                const on = e.priority === l.value;
                return (
                  <button
                    key={l.value}
                    type="button"
                    role="radio"
                    aria-checked={on}
                    className={`segmented__item segmented__item--${l.value}${on ? ' is-on' : ''}`}
                    onClick={() => dispatch({ type: 'setPriority', id: e.id, priority: on ? null : l.value })}
                  >
                    {l.label}
                  </button>
                );
              })}
            </div>
          </li>
        ))}
      </ul>

      <div className="actions actions--sticky">
        <button type="button" className="btn btn--primary" onClick={back}>
          Done
        </button>
      </div>
    </main>
  );
}
