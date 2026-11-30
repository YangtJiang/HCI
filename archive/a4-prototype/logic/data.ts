import type { Exercise, Substitute } from './types';

/** Push-day routine, in its original order. Bench and Shoulder Press are already done. */
export const ROUTINE: Exercise[] = [
  { id: 'bench', name: 'Bench Press', order: 1, priority: 'High', minutes: 12, completed: true },
  { id: 'shoulder', name: 'Shoulder Press', order: 2, priority: 'High', minutes: 10, completed: true },
  { id: 'chest-fly', name: 'Chest Fly', order: 3, priority: 'Medium', minutes: 8, completed: false },
  { id: 'triceps', name: 'Triceps Pushdown', order: 4, priority: 'Medium', minutes: 7, completed: false },
  { id: 'lateral', name: 'Lateral Raise', order: 5, priority: 'High', minutes: 8, completed: false },
];

/** The exercise the user was about to start but can't do right now. */
export const BLOCKED_EXERCISE_ID = 'chest-fly';

/** Hard limit: the user must leave the gym in this many minutes. */
export const MINUTES_REMAINING = 15;

/** Same-muscle alternatives, keyed by exercise id. Used by the Order-Sensitive Adapter path. */
export const SUBSTITUTES: Record<string, Substitute> = {
  'chest-fly': { name: 'Dumbbell Fly', minutes: 8, equipment: 'dumbbells' },
};
