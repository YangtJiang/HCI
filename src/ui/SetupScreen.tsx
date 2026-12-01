import { useMemo, useState } from 'react';
import { decisionCount } from '../engine/preferences';
import { DEMO_WORKOUTS } from '../domain/demos';
import { parseWorkout } from '../domain/parse';
import type { AppState } from '../state/app';
import type { Dispatch } from './common';
import { OTHER_LANGUAGE, pick, SHOW_LANGUAGE_LINK } from '../i18n';

export function SetupScreen({ state, dispatch }: { state: AppState; dispatch: Dispatch }) {
  const empty = state.draftText.trim().length === 0;
  const count = useMemo(() => parseWorkout(state.draftText).exercises.length, [state.draftText]);
  const recent = state.templates.slice(0, 4);
  const learned = decisionCount(state.swapPrefs);
  const [confirmReset, setConfirmReset] = useState(false);

  return (
    <main className="screen">
      <h1 className="title">{pick("What's your workout?", '今天练什么？')}</h1>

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
          placeholder={pick('Bench Press 3x8\nIncline Dumbbell Press 3x10\nShoulder Press 3x10\n…', '杠铃卧推 3x8\n上斜哑铃卧推 3x10\n哑铃推举 3组10次\n…')}
          aria-label={pick('Planned workout, one exercise per line', '训练计划，每行一个动作')}
          rows={8}
          autoFocus={empty}
          spellCheck={false}
        />

        <div className="chips" aria-label={pick('Examples', '示例')}>
          <span className="chips__label">{pick('Try', '示例')}</span>
          {DEMO_WORKOUTS.map((d) => (
            <button key={d.id} type="button" className="chip" onClick={() => dispatch({ type: 'setText', text: d.text })}>
              {d.label}
            </button>
          ))}
        </div>

        {recent.length > 0 && (
          <div className="chips" aria-label={pick('Recent workouts', '最近的训练')}>
            <span className="chips__label">{pick('Recent', '最近')}</span>
            {recent.map((t) => (
              <button key={t.id} type="button" className="chip" onClick={() => dispatch({ type: 'openTemplate', id: t.id })}>
                {t.name}
              </button>
            ))}
          </div>
        )}

        <div className="actions">
          {!empty && count === 0 && <p className="hint">{pick('Add one exercise per line', '每行写一个动作')}</p>}
          <button type="submit" className="btn btn--primary" disabled={count === 0}>
            {pick('Continue', '继续')}
          </button>
        </div>
      </form>

      {learned > 0 && (
        <p className="footnote">
          {pick(`Swap suggestions learn from your choices (${learned} so far).`, `换动作建议会根据你的选择调整（已记录 ${learned} 次）。`)}{' '}
          <button
            type="button"
            className="link"
            onClick={() => (confirmReset ? (dispatch({ type: 'resetLearning' }), setConfirmReset(false)) : setConfirmReset(true))}
          >
            {confirmReset ? pick('Tap again to forget', '再点一次清除') : pick('Reset', '重置')}
          </button>
        </p>
      )}

      {SHOW_LANGUAGE_LINK && (
        <p className="footnote">
          <a className="link" href={OTHER_LANGUAGE.href} lang={pick('zh', 'en')}>
            {OTHER_LANGUAGE.label}
          </a>
        </p>
      )}
    </main>
  );
}
