import type { Fatigue, Movement, Muscle } from './types';

export const MUSCLE_LABELS: Record<Muscle, string> = {
  chest: 'Chest',
  'front-delts': 'Front shoulders',
  'side-delts': 'Side shoulders',
  'rear-delts': 'Rear shoulders',
  triceps: 'Triceps',
  biceps: 'Biceps',
  forearms: 'Forearms',
  lats: 'Lats',
  'upper-back': 'Upper back',
  traps: 'Traps',
  'lower-back': 'Lower back',
  abs: 'Abs',
  obliques: 'Obliques',
  glutes: 'Glutes',
  quads: 'Quads',
  hamstrings: 'Hamstrings',
  adductors: 'Inner thighs',
  calves: 'Calves',
};

export const MUSCLES = Object.keys(MUSCLE_LABELS) as Muscle[];

export const MOVEMENT_LABELS: Record<Movement, string> = {
  'horizontal-push': 'Horizontal push',
  'vertical-push': 'Overhead push',
  'horizontal-pull': 'Row',
  'vertical-pull': 'Vertical pull',
  squat: 'Squat',
  hinge: 'Hinge',
  lunge: 'Single leg',
  isolation: 'Isolation',
  core: 'Core',
  carry: 'Carry',
  cardio: 'Cardio',
  warmup: 'Warm-up',
  mobility: 'Stretch',
  other: 'Other',
};

export const MOVEMENTS = Object.keys(MOVEMENT_LABELS) as Movement[];

export const EFFORT_OPTIONS: { value: Fatigue; label: string }[] = [
  { value: 2, label: 'Light' },
  { value: 3, label: 'Moderate' },
  { value: 4, label: 'Hard' },
  { value: 5, label: 'Very hard' },
];

export function effortLabel(f: Fatigue): string {
  if (f <= 2) return 'Light';
  if (f === 3) return 'Moderate';
  if (f === 4) return 'Hard';
  return 'Very hard';
}

export function formatSetsReps(sets: number | null, reps: string | null): string {
  if (sets && reps) return `${sets} × ${reps}`;
  if (sets) return `${sets} sets`;
  if (reps) return reps;
  return '';
}
