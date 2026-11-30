import type { StrategyId, Workout } from '../domain/types';
import type { AppState } from '../state/app';
import { TopBar, type Dispatch } from './common';

export const STRATEGY_COPY: Record<StrategyId, { title: string; detail: string }> = {
  'same-movement': { title: 'Same movement type', detail: 'Swap in something similar' },
  performance: { title: 'Preserve performance', detail: 'Keep key lifts strong' },
  priority: { title: 'Priority first', detail: 'Most important exercises first' },
  time: { title: 'Time efficient', detail: 'Make the most of my time' },
};

const ORDER: StrategyId[] = ['same-movement', 'performance', 'priority', 'time'];
export const TIME_PRESETS: (number | null)[] = [null, 30, 45, 60, 90];

export function StrategyScreen({ state, draft, dispatch }: { state: AppState; draft: Workout; dispatch: Dispatch }) {
  const { strategy, timeLimit } = state;
  const prioritized = draft.exercises.filter((e) => e.priority !== null).length;

  const choose = (id: StrategyId) => {
    dispatch({ type: 'setStrategy', strategy: id });
    if (id === 'priority' && strategy !== 'priority') dispatch({ type: 'go', screen: 'priorities' });
  };

  return (
    <main className="screen">
      <TopBar onBack={() => dispatch({ type: 'go', screen: 'review' })} backLabel={draft.name || 'Workout'} />
      <h1 className="title">What matters most to you?</h1>

      <div className="options" role="radiogroup" aria-label="What matters most to you?">
        {ORDER.map((id) => {
          const on = strategy === id;
          return (
            <div key={id} className={`option${on ? ' is-on' : ''}`}>
              <button type="button" role="radio" aria-checked={on} className="option__button" onClick={() => choose(id)}>
                <span className="option__title">{STRATEGY_COPY[id].title}</span>
                <span className="option__detail">{STRATEGY_COPY[id].detail}</span>
              </button>

              {on && id === 'priority' && (
                <button type="button" className="option__extra link" onClick={() => dispatch({ type: 'go', screen: 'priorities' })}>
                  {prioritized > 0 ? `${prioritized} set · Edit priorities` : 'Set priorities'}
                </button>
              )}

              {on && id === 'time' && (
                <div className="option__extra">
                  <span className="chips__label">Time available</span>
                  <div className="segmented">
                    {TIME_PRESETS.map((m) => (
                      <button
                        key={m ?? 'any'}
                        type="button"
                        className={`segmented__item${timeLimit === m ? ' is-on' : ''}`}
                        onClick={() => dispatch({ type: 'setTimeLimit', minutes: m })}
                      >
                        {m === null ? 'Any' : `${m}m`}
                      </button>
                    ))}
                  </div>
                </div>
              )}
            </div>
          );
        })}
      </div>

      <div className="actions actions--sticky">
        <button
          type="button"
          className="btn btn--primary btn--large"
          disabled={!strategy}
          onClick={() => dispatch({ type: 'start', now: Date.now() })}
        >
          Start workout
        </button>
      </div>
    </main>
  );
}
