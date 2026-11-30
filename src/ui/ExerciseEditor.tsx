import { useState } from 'react';
import { EFFORT_OPTIONS, MOVEMENT_LABELS, MOVEMENTS, MUSCLE_LABELS, MUSCLES } from '../domain/labels';
import type { Exercise, Fatigue, Muscle } from '../domain/types';
import type { ExercisePatch } from '../state/app';
import { Sheet, type Dispatch } from './common';
import { pick } from '../i18n';

/** Optional correction of the automatic details. Changes apply immediately. */
export function ExerciseEditor({ exercise: e, dispatch, onClose }: { exercise: Exercise; dispatch: Dispatch; onClose: () => void }) {
  const [name, setName] = useState(e.name);
  const [showMore, setShowMore] = useState(e.match === 'unknown');
  const edit = (patch: ExercisePatch) => dispatch({ type: 'editExercise', id: e.id, patch });

  const toggleMuscle = (key: 'primary' | 'secondary', m: Muscle) => {
    const other = key === 'primary' ? 'secondary' : 'primary';
    const list = e[key].includes(m) ? e[key].filter((x) => x !== m) : [...e[key], m];
    edit({ [key]: list, [other]: e[other].filter((x) => x !== m) });
  };

  return (
    <Sheet title={pick('Exercise', '动作')} onClose={onClose}>
      <label className="field">
        <span className="field__label">{pick('Name', '名称')}</span>
        <input
          className="input"
          value={name}
          onChange={(ev) => setName(ev.target.value)}
          onBlur={() => name.trim() && name !== e.name && edit({ name: name.trim() })}
        />
      </label>

      <div className="field-row">
        <div className="field">
          <span className="field__label">{pick('Sets', '组数')}</span>
          <Stepper value={e.sets ?? 3} min={1} max={12} onChange={(v) => edit({ sets: v })} />
        </div>
        <label className="field">
          <span className="field__label">{pick('Reps', '次数')}</span>
          <input className="input" value={e.reps ?? ''} placeholder="10" onChange={(ev) => edit({ reps: ev.target.value || null })} />
        </label>
        <div className="field">
          <span className="field__label">{pick('Minutes', '分钟')}</span>
          <Stepper value={e.minutes} min={1} max={90} onChange={(v) => edit({ minutes: v })} />
        </div>
      </div>

      {!showMore ? (
        <button type="button" className="link" onClick={() => setShowMore(true)}>
          {MOVEMENT_LABELS[e.movement]}
          {e.primary.length > 0 && ` · ${e.primary.map((m) => MUSCLE_LABELS[m]).join(pick(', ', '、'))}`}{pick(' — change', ' — 修改')}
        </button>
      ) : (
        <>
          <label className="field">
            <span className="field__label">{pick('Type', '类型')}</span>
            <select className="input" value={e.movement} onChange={(ev) => edit({ movement: ev.target.value as Exercise['movement'] })}>
              {MOVEMENTS.map((m) => (
                <option key={m} value={m}>
                  {MOVEMENT_LABELS[m]}
                </option>
              ))}
            </select>
          </label>

          <div className="field">
            <span className="field__label">{pick('Main muscles', '主要肌群')}</span>
            <MuscleChips selected={e.primary} onToggle={(m) => toggleMuscle('primary', m)} />
          </div>
          <div className="field">
            <span className="field__label">{pick('Also works', '辅助肌群')}</span>
            <MuscleChips selected={e.secondary} onToggle={(m) => toggleMuscle('secondary', m)} />
          </div>

          <div className="field">
            <span className="field__label">{pick('Effort', '强度')}</span>
            <div className="segmented">
              {EFFORT_OPTIONS.map((o) => (
                <button
                  key={o.value}
                  type="button"
                  className={`segmented__item${effortBucket(e.fatigue) === o.value ? ' is-on' : ''}`}
                  onClick={() => edit({ fatigue: o.value })}
                >
                  {o.label}
                </button>
              ))}
            </div>
          </div>
        </>
      )}

      <div className="sheet__actions">
        {e.edited && (
          <button type="button" className="btn btn--ghost" onClick={() => dispatch({ type: 'resetExercise', id: e.id })}>
            {pick('Reset', '重置')}
          </button>
        )}
        <button type="button" className="btn btn--primary" onClick={onClose}>
          {pick('Done', '完成')}
        </button>
      </div>
    </Sheet>
  );
}

function effortBucket(f: Fatigue): Fatigue {
  return f <= 2 ? 2 : f;
}

function MuscleChips({ selected, onToggle }: { selected: Muscle[]; onToggle: (m: Muscle) => void }) {
  return (
    <div className="chips chips--wrap">
      {MUSCLES.map((m) => (
        <button key={m} type="button" className={`chip chip--small${selected.includes(m) ? ' is-on' : ''}`} onClick={() => onToggle(m)}>
          {MUSCLE_LABELS[m]}
        </button>
      ))}
    </div>
  );
}

export function Stepper({ value, min, max, onChange }: { value: number; min: number; max: number; onChange: (v: number) => void }) {
  return (
    <div className="stepper">
      <button type="button" onClick={() => onChange(Math.max(min, value - 1))} aria-label={pick('Less', '减少')} disabled={value <= min}>
        −
      </button>
      <span className="stepper__value">{value}</span>
      <button type="button" onClick={() => onChange(Math.min(max, value + 1))} aria-label={pick('More', '增加')} disabled={value >= max}>
        +
      </button>
    </div>
  );
}
