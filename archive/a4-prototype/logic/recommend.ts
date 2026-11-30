import type { Exercise, Substitute } from './types';
import type { UserType } from './userTypes';

/**
 * Greedy next-exercise recommender. Uses only the routine and the time left.
 *
 * Step 1, hard filters (an exercise is excluded if any is true):
 *   - it is already completed
 *   - it is the blocked exercise the user can't do right now
 *   - its estimated duration is longer than the time remaining
 *
 * Step 2, score every survivor:
 *   score = PRIORITY[priority] − ORDER_PENALTY × positionsMoved
 *
 *   positionsMoved = |order − order of the blocked exercise|, i.e. how far the
 *   exercise jumps ahead of where the user is in the original routine.
 *
 * Step 3, pick the highest score. Ties go to the earlier exercise in the routine,
 * so the result is fully deterministic.
 *
 * The priority gap (10) is larger than the biggest possible order penalty with five
 * exercises (2 × 4 = 8), so priority always decides first and routine order only
 * breaks ties between exercises of equal priority.
 */
export const SCORING = {
  priority: { High: 30, Medium: 20 },
  orderPenaltyPerStep: 2,
} as const;

export interface ScoredExercise {
  exercise: Exercise;
  priority: number;
  positionsMoved: number;
  orderPenalty: number;
  total: number;
}

export interface RecommendationInput {
  routine: Exercise[];
  blockedExerciseId: string;
  minutesRemaining: number;
}

export interface Recommendation {
  /** The single recommended exercise, or null if nothing fits. */
  pick: Exercise | null;
  /** All feasible exercises with their scores, best first. */
  ranked: ScoredExercise[];
  /** One or two short sentences explaining the decision. */
  why: string;
}

export function recommendNextExercise(input: RecommendationInput): Recommendation {
  const { routine, blockedExerciseId, minutesRemaining } = input;
  const blocked = routine.find((e) => e.id === blockedExerciseId);
  const anchorOrder = blocked ? blocked.order : 1;

  const ranked = routine
    .filter((e) => !e.completed && e.id !== blockedExerciseId && e.minutes <= minutesRemaining)
    .map((exercise) => scoreExercise(exercise, anchorOrder))
    .sort((a, b) => b.total - a.total || a.exercise.order - b.exercise.order);

  const best = ranked[0];
  return {
    pick: best ? best.exercise : null,
    ranked,
    why: best ? explainPick(best, ranked[1], minutesRemaining) : explainNoPick(minutesRemaining),
  };
}

function scoreExercise(exercise: Exercise, anchorOrder: number): ScoredExercise {
  const priority = SCORING.priority[exercise.priority];
  const positionsMoved = Math.abs(exercise.order - anchorOrder);
  const orderPenalty = SCORING.orderPenaltyPerStep * positionsMoved;
  return { exercise, priority, positionsMoved, orderPenalty, total: priority - orderPenalty };
}

function explainPick(best: ScoredExercise, runnerUp: ScoredExercise | undefined, minutesRemaining: number): string {
  const fits = `fits in your ${minutesRemaining} minutes`;
  if (!runnerUp) return `It's the only remaining exercise that ${fits}.`;

  const other = runnerUp.exercise.name;
  if (best.priority > runnerUp.priority) {
    return `It's high priority and ${fits}, so it goes ahead of ${other} (medium priority).`;
  }
  return `It's next in your original plan and ${fits}.`;
}

function explainNoPick(minutesRemaining: number): string {
  return `No remaining exercise fits in your ${minutesRemaining} minutes. End the session here.`;
}

export interface Projection {
  /** Exercises that fit in the time left, in the order they'd be done. */
  planned: Exercise[];
  /** Exercises that would run past the time limit. */
  dropped: Exercise[];
  minutesUsed: number;
}

/**
 * Projects the rest of the session: the pick first, then the remaining exercises
 * (including the blocked one, which may free up later) by the same
 * priority-then-order rule, keeping each one that still fits in the time left.
 */
export function projectWorkout(routine: Exercise[], pick: Exercise | null, minutesRemaining: number): Projection {
  const rest = routine
    .filter((e) => !e.completed && e.id !== pick?.id)
    .sort((a, b) => SCORING.priority[b.priority] - SCORING.priority[a.priority] || a.order - b.order);

  const planned: Exercise[] = [];
  const dropped: Exercise[] = [];
  let minutesUsed = 0;
  for (const e of pick ? [pick, ...rest] : []) {
    if (minutesUsed + e.minutes <= minutesRemaining) {
      planned.push(e);
      minutesUsed += e.minutes;
    } else {
      dropped.push(e);
    }
  }
  if (!pick) dropped.push(...rest);
  return { planned, dropped, minutesUsed };
}

/* ------------------------------------------------------------------------- */
/* Adapted plan per user type                                                 */
/* ------------------------------------------------------------------------- */
/*
 * Same scenario for every type (blocked exercise, hard time limit), different
 * adaptation, matching the A4 archetypes:
 *
 *   Time-Limited Trainer     skip and reorder: recommendNextExercise() above.
 *   Routine Protector        keep the original order; work in on the blocked
 *                            exercise; if time runs out, drop from the end.
 *   Order-Sensitive Adapter  swap the blocked exercise for a same-muscle
 *                            substitute in the same slot; drop from the end.
 */

export type RowState = 'done' | 'next' | 'planned' | 'dropped';

export interface PlanRow {
  id: string;
  name: string;
  minutes: number;
  /** Position in the original routine (a substitute keeps its original's slot). */
  order: number;
  state: RowState;
  note?: string;
}

export interface AdaptedPlan {
  next: PlanRow | null;
  why: string;
  /** What to do if the recommendation doesn't work out (Routine Protector only). */
  fallback: string | null;
  rows: PlanRow[];
  minutesUsed: number;
}

export interface PlanInput extends RecommendationInput {
  substitutes: Record<string, Substitute>;
}

export function planForUserType(type: UserType, input: PlanInput): AdaptedPlan {
  if (type === 'routine') return protectRoutine(input);
  if (type === 'order') return adaptWithSubstitute(input);
  return limitToTime(input);
}

function limitToTime(input: PlanInput): AdaptedPlan {
  const { routine, minutesRemaining } = input;
  const rec = recommendNextExercise(input);
  const proj = projectWorkout(routine, rec.pick, minutesRemaining);
  return finish(routine, proj, {}, rec.why, null);
}

function protectRoutine(input: PlanInput): AdaptedPlan {
  const { routine, blockedExerciseId, minutesRemaining } = input;
  const remaining = routine.filter((e) => !e.completed).sort((a, b) => a.order - b.order);
  const fill = fillInOrder(remaining, minutesRemaining);
  const [first, second] = fill.planned;

  let why = noFitMessage(minutesRemaining);
  let fallback: string | null = null;
  if (first) {
    why =
      first.id === blockedExerciseId
        ? 'Keeps your plan in order: ask to alternate sets with the person on the machine.'
        : "It's next in your original order.";
    if (fill.dropped.length > 0) why += ` ${dropSentence(fill, remaining.length, minutesRemaining)}`;
    if (first.id === blockedExerciseId && second) fallback = `Do ${second.name} first, then come back to ${first.name}.`;
  }

  return finish(routine, fill, { [blockedExerciseId]: 'work in' }, why, fallback);
}

function adaptWithSubstitute(input: PlanInput): AdaptedPlan {
  const { routine, blockedExerciseId, minutesRemaining, substitutes } = input;
  const blocked = routine.find((e) => e.id === blockedExerciseId);
  const sub = substitutes[blockedExerciseId];
  if (!blocked || !sub) return protectRoutine(input);

  const subId = `${blocked.id}-sub`;
  const remaining = routine
    .filter((e) => !e.completed)
    .sort((a, b) => a.order - b.order)
    .map((e) => (e.id === blocked.id ? { ...e, id: subId, name: sub.name, minutes: sub.minutes } : e));
  const fill = fillInOrder(remaining, minutesRemaining);

  let why = noFitMessage(minutesRemaining);
  if (fill.planned[0]) {
    why =
      fill.planned[0].id === subId
        ? `Same muscle as ${blocked.name}, using ${sub.equipment}, so your exercise order stays intact.`
        : "It's next in your original order.";
    if (fill.dropped.length > 0) why += ` ${dropSentence(fill, remaining.length, minutesRemaining)}`;
  }

  return finish(routine, fill, { [subId]: `instead of ${blocked.name}` }, why, null);
}

/** Keeps exercises in the given order, skipping any that would run past the time limit. */
function fillInOrder(list: Exercise[], minutesRemaining: number): Projection {
  const planned: Exercise[] = [];
  const dropped: Exercise[] = [];
  let minutesUsed = 0;
  for (const e of list) {
    if (minutesUsed + e.minutes <= minutesRemaining) {
      planned.push(e);
      minutesUsed += e.minutes;
    } else {
      dropped.push(e);
    }
  }
  return { planned, dropped, minutesUsed };
}

function dropSentence(fill: Projection, total: number, minutesRemaining: number): string {
  const names = fill.dropped.map((e) => e.name).join(' and ');
  const verb = fill.dropped.length === 1 ? 'comes' : 'come';
  return `Only ${fill.planned.length} of ${total} fit in ${minutesRemaining} min, so ${names} ${verb} off the end.`;
}

function noFitMessage(minutesRemaining: number): string {
  return `No remaining exercise fits in your ${minutesRemaining} minutes. End the session here.`;
}

function finish(
  routine: Exercise[],
  fill: Projection,
  notes: Record<string, string>,
  why: string,
  fallback: string | null,
): AdaptedPlan {
  const row = (e: Exercise, state: RowState): PlanRow => ({
    id: e.id,
    name: e.name,
    minutes: e.minutes,
    order: e.order,
    state,
    note: state === 'dropped' ? undefined : notes[e.id],
  });
  const rows = [
    ...routine.filter((e) => e.completed).map((e) => row(e, 'done')),
    ...fill.planned.map((e, i) => row(e, i === 0 ? 'next' : 'planned')),
    ...fill.dropped.map((e) => row(e, 'dropped')),
  ];
  return { next: rows.find((r) => r.state === 'next') ?? null, why, fallback, rows, minutesUsed: fill.minutesUsed };
}
