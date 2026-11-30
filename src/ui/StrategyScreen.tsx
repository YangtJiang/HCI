import type { StrategyId, Workout } from '../domain/types';
import type { AppState } from '../state/app';
import { TopBar, type Dispatch } from './common';
import { pick } from '../i18n';

export const STRATEGY_COPY: Record<StrategyId, { title: string; detail: string }> = {
  'same-movement': pick({ title: 'Same movement type', detail: 'Swap in something similar' }, { title: '同类动作', detail: '换一个练同样部位的动作' }),
  performance: pick({ title: 'Preserve performance', detail: 'Keep key lifts strong' }, { title: '保持状态', detail: '让关键动作发挥最好' }),
  priority: pick({ title: 'Priority first', detail: 'Most important exercises first' }, { title: '重要的先做', detail: '最重要的动作优先' }),
  time: pick({ title: 'Time efficient', detail: 'Make the most of my time' }, { title: '省时间', detail: '充分利用我的时间' }),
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
      <TopBar onBack={() => dispatch({ type: 'go', screen: 'review' })} backLabel={draft.name || pick('Workout', '训练')} />
      <h1 className="title">{pick('What matters most to you?', '你最看重什么？')}</h1>

      <div className="options" role="radiogroup" aria-label={pick('What matters most to you?', '你最看重什么？')}>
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
                  {prioritized > 0 ? pick(`${prioritized} set · Edit priorities`, `已设 ${prioritized} 个 · 修改优先级`) : pick('Set priorities', '设置优先级')}
                </button>
              )}

              {on && id === 'time' && (
                <div className="option__extra">
                  <span className="chips__label">{pick('Time available', '可用时间')}</span>
                  <div className="segmented">
                    {TIME_PRESETS.map((m) => (
                      <button
                        key={m ?? 'any'}
                        type="button"
                        className={`segmented__item${timeLimit === m ? ' is-on' : ''}`}
                        onClick={() => dispatch({ type: 'setTimeLimit', minutes: m })}
                      >
                        {m === null ? pick('Any', '不限') : pick(`${m}m`, `${m}分钟`)}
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
          {pick('Start workout', '开始训练')}
        </button>
      </div>
    </main>
  );
}
