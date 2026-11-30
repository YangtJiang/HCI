import { useState } from 'react';
import { formatSetsReps, MOVEMENT_LABELS, MUSCLE_LABELS } from '../domain/labels';
import type { Exercise, Workout } from '../domain/types';
import { TopBar, totalMinutes, type Dispatch } from './common';
import { ExerciseEditor } from './ExerciseEditor';

export function exerciseSubtitle(e: Exercise): string {
  const parts = [formatSetsReps(e.sets, e.reps)];
  if (e.match === 'unknown') parts.push('Tap to add details');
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
      <TopBar onBack={() => dispatch({ type: 'go', screen: 'setup' })} backLabel="Edit" />

      <input
        className="title title--input"
        value={draft.name}
        onChange={(e) => dispatch({ type: 'renameWorkout', name: e.target.value })}
        aria-label="Workout name"
      />
      <p className="meta">
        {draft.exercises.length} exercises · about {minutes} min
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
              <span className="row__time">{e.minutes} min</span>
            </button>
          </li>
        ))}
      </ol>

      <div className="actions actions--sticky">
        <button type="button" className="btn btn--primary" onClick={() => dispatch({ type: 'go', screen: 'strategy' })}>
          Next
        </button>
      </div>

      {editingExercise && (
        <ExerciseEditor exercise={editingExercise} dispatch={dispatch} onClose={() => setEditing(null)} />
      )}
    </main>
  );
}
