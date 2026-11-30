/** Shared exercise representation used by the parser, ranking engine, session and UI. */

export type Muscle =
  | 'chest'
  | 'front-delts'
  | 'side-delts'
  | 'rear-delts'
  | 'triceps'
  | 'biceps'
  | 'forearms'
  | 'lats'
  | 'upper-back'
  | 'traps'
  | 'lower-back'
  | 'abs'
  | 'obliques'
  | 'glutes'
  | 'quads'
  | 'hamstrings'
  | 'adductors'
  | 'calves';

export type Movement =
  | 'horizontal-push'
  | 'vertical-push'
  | 'horizontal-pull'
  | 'vertical-pull'
  | 'squat'
  | 'hinge'
  | 'lunge'
  | 'isolation'
  | 'core'
  | 'carry'
  | 'cardio'
  | 'warmup'
  | 'mobility'
  | 'other';

export type Equipment =
  | 'barbell'
  | 'dumbbell'
  | 'machine'
  | 'cable'
  | 'smith'
  | 'bodyweight'
  | 'kettlebell'
  | 'band'
  | 'plate'
  | 'other';

/** Explicit user priority. `null` = never set, treated as neutral (same as normal). */
export type Priority = 'high' | 'normal' | 'low' | null;

/** 1 = very light (e.g. calf raise) … 5 = very demanding (e.g. heavy squat/deadlift). */
export type Fatigue = 1 | 2 | 3 | 4 | 5;

/** How the exercise was identified. */
export type MatchQuality = 'exact' | 'close' | 'guess' | 'unknown';

/** Metadata the user can override. */
export interface ExerciseMeta {
  movement: Movement;
  primary: Muscle[];
  secondary: Muscle[];
  fatigue: Fatigue;
}

export interface Exercise extends ExerciseMeta {
  /** Unique within a workout. */
  id: string;
  name: string;
  sets: number | null;
  /** Free-form reps text: "8", "8-10", "AMRAP", "30s". */
  reps: string | null;
  /** Estimated total minutes, including rest periods. */
  minutes: number;
  priority: Priority;
  /** 0-based position in the original workout. */
  position: number;
  /** Catalog entry this was matched to, or null for unknown exercises. */
  catalogId: string | null;
  match: MatchQuality;
  equipment?: Equipment;
  /** Set on a swap suggested from the library: the id of the planned exercise it replaces. */
  replaces?: string;
  /** Fields the user edited by hand. */
  edited?: Partial<Record<'meta' | 'minutes' | 'sets' | 'name', true>>;
}

export interface Workout {
  id: string;
  name: string;
  /** The text the user entered, kept so it can be edited again. */
  text: string;
  exercises: Exercise[];
  updatedAt: number;
}

export type StrategyId = 'same-movement' | 'performance' | 'priority' | 'time';
