import { useState } from 'react';
import { formatSetsReps, MOVEMENT_LABELS, MUSCLE_LABELS } from '../domain/labels';
import type { Exercise, Workout } from '../domain/types';
import { TopBar, totalMinutes, type Dispatch } from './common';
import { ExerciseEditor } from './ExerciseEditor';
import { pick } from '../i18n';

export function exerciseSubtitle(e: Exercise): string {
  const parts = [formatSetsReps(e.sets, e.reps)];
  if (e.match === 'unknown') parts.push(pick('Tap to add details', '点击补充信息'));
  else {
    const muscle = e.primary[0] ? MUSCLE_LABELS[e.primary[0]] : null;
    parts.push(muscle ?? MOVEMENT_LABELS[e.movement]);
  }
  return parts.filter(Boolean).join(' · ');
}

export function ReviewScreen({ draft, dispatch }: { draft: Workout; dispatch: Dispatch }) {
  const [editing, setEditing] = useState<string | null>(null);
  const editingExercise = draft.exercises.find((e) => e.id === editing) ?? null;
  const minutes = totalMinutes(draft.exercises);

  return (
    <main className="screen">
      <TopBar onBack={() => dispatch({ type: 'go', screen: 'setup' })} backLabel={pick('Edit', '修改')} />

      <input
        className="title title--input"
        value={draft.name}
        onChange={(e) => dispatch({ type: 'renameWorkout', name: e.target.value })}
        aria-label={pick('Workout name', '训练名称')}
      />
      <p className="meta">
        {pick(`${draft.exercises.length} exercises · about ${minutes} min`, `${draft.exercises.length} 个动作 · 约 ${minutes} 分钟`)}
      </p>

      <ol className="list">
        {draft.exercises.map((e) => (
          <li key={e.id}>
            <button type="button" className="row" onClick={() => setEditing(e.id)}>
              <span className="row__num">{e.position + 1}</span>
              <span className="row__main">
                <span className="row__name">{e.name}</span>
                <span className={`row__sub${e.match === 'unknown' ? ' row__sub--flag' : ''}`}>{exerciseSubtitle(e)}</span>
              </span>
              <span className="row__time">{pick(`${e.minutes} min`, `${e.minutes} 分钟`)}</span>
            </button>
          </li>
        ))}
      </ol>

      <div className="actions actions--sticky">
        <button type="button" className="btn btn--primary" onClick={() => dispatch({ type: 'go', screen: 'strategy' })}>
          {pick('Next', '下一步')}
        </button>
      </div>

      {editingExercise && (
        <ExerciseEditor exercise={editingExercise} dispatch={dispatch} onClose={() => setEditing(null)} />
      )}
    </main>
  );
}
