/**
 * Workout session state machine. Pure: every transition returns a new Session and takes
 * the current time as an argument, so it is easy to test and to persist.
 */
import { CATALOG_BY_ID } from '../domain/catalog';
import type { Equipment, Exercise, StrategyId } from '../domain/types';
import type { SwapPrefs } from '../engine/preferences';
import { rankCandidates, remainingExercises, isHeld, type Deferral, type RankInput } from '../engine/rank';
import { findSubstitutes, MAX_SWAPS_PER_EXERCISE } from '../engine/substitutes';

export type SessionAction = 'start' | 'done' | 'alternate' | 'retry' | 'select';

export interface LastEvent {
  kind: 'done' | 'alternate';
  exerciseId: string;
  name: string;
  /** True when the exercise was a swap from the library rather than part of the plan. */
  swap?: boolean;
  /** For a swap: the planned exercise it counted as (done) or was offered for (turned down). */
  forName?: string;
}

export interface SessionCore {
  exercises: Exercise[];
  strategy: StrategyId;
  /** Minutes the user has for the whole workout, or null for no limit. */
  timeLimit: number | null;
  startedAt: number;
  /** Planned exercise ids that are complete (directly or via a swap). */
  doneIds: string[];
  deferrals: Record<string, Deferral>;
  /** Library swaps currently on the card or used to complete a planned exercise. */
  extras: Exercise[];
  /** Planned id → id of the swap (in `extras`) that completed it. */
  replacements: Record<string, string>;
  /** Planned id → library ids the user turned down as swaps for it. */
  rejectedSwaps: Record<string, string[]>;
  displacedId: string | null;
  /** The exercise on the card. Null when finished, or when everything left is on hold. */
  currentId: string | null;
  /** True when the user picked the card from the plan (so the app doesn't explain it). */
  chosenByUser?: boolean;
  lastEvent: LastEvent | null;
  finishedAt: number | null;
  endedEarly: boolean;
}

export interface Session extends SessionCore {
  id: string;
  workoutId: string;
  workoutName: string;
  /** Learned swap preferences at the start of the session (read-only during it). */
  prefs?: SwapPrefs;
  /** Previous states for Undo, most recent last. */
  history: SessionCore[];
}

const MAX_HISTORY = 40;

export function minutesLeft(s: Pick<SessionCore, 'timeLimit' | 'startedAt'>, now: number): number | null {
  if (s.timeLimit === null) return null;
  return Math.max(0, s.timeLimit - (now - s.startedAt) / 60000);
}

function rankInput(s: SessionCore, now: number, lastAction: SessionAction, includeHeld = false): RankInput {
  return {
    exercises: s.exercises,
    doneIds: s.doneIds,
    deferrals: s.deferrals,
    displacedId: s.displacedId,
    strategy: s.strategy,
    minutesLeft: minutesLeft(s, now),
    lastAction,
    includeHeld,
  };
}

/**
 * Library swaps for the put-off exercise. Only the "Same movement type" strategy uses them,
 * and at most MAX_SWAPS_PER_EXERCISE are offered per exercise, so Alternate always terminates.
 */
export function swapCandidates(s: SessionCore, prefs?: SwapPrefs): Exercise[] {
  if (s.strategy !== 'same-movement' || !s.displacedId || s.doneIds.includes(s.displacedId)) return [];
  const target = s.exercises.find((e) => e.id === s.displacedId);
  if (!target) return [];
  const rejected = s.rejectedSwaps[target.id] ?? [];
  const exclude = new Set<string>(rejected);
  for (const e of s.exercises) if (e.catalogId) exclude.add(e.catalogId);
  // Offer one swap at a time, in the personalized order from findSubstitutes (the ranker would
  // otherwise re-sort several swaps by raw similarity and ignore learned preferences).
  return findSubstitutes(target, exclude, Math.min(1, MAX_SWAPS_PER_EXERCISE - rejected.length), undefined, {
    prefs,
    busyEquipment: busyEquipment(s, target.id),
  });
}

/** Equipment of the swaps turned down for a planned exercise (probably taken right now). */
export function busyEquipment(s: SessionCore, plannedId: string): Equipment[] {
  return (s.rejectedSwaps[plannedId] ?? [])
    .map((id) => CATALOG_BY_ID[id]?.equipment)
    .filter((eq): eq is Equipment => !!eq && eq !== 'bodyweight' && eq !== 'other');
}

/** Choose the next card. Returns the session with currentId (and extras, if a swap was chosen) set. */
function pickNext(s: SessionCore, now: number, action: SessionAction, prefs?: SwapPrefs): SessionCore {
  const swaps = swapCandidates(s, prefs);
  const best = rankCandidates({ ...rankInput(s, now, action), substitutes: swaps })[0]?.exercise ?? null;
  if (!best) return { ...s, currentId: null, chosenByUser: false };
  if (best.replaces) {
    return { ...s, currentId: best.id, chosenByUser: false, extras: [...s.extras.filter((e) => e.id !== best.id), best] };
  }
  return { ...s, currentId: best.id, chosenByUser: false };
}

/** Drop swaps that are neither on the card nor used to complete something. */
function pruneExtras(s: SessionCore): SessionCore {
  const used = new Set(Object.values(s.replacements));
  return { ...s, extras: s.extras.filter((e) => e.id === s.currentId || used.has(e.id)) };
}

function core(s: Session): SessionCore {
  const { id: _id, workoutId: _w, workoutName: _n, prefs: _p, history: _h, ...rest } = s;
  return rest;
}

/** Apply a change and push the previous state onto the undo stack. */
function commit(prev: Session, next: SessionCore): Session {
  return {
    ...pruneExtras(next),
    id: prev.id,
    workoutId: prev.workoutId,
    workoutName: prev.workoutName,
    ...(prev.prefs ? { prefs: prev.prefs } : {}),
    history: [...prev.history, core(prev)].slice(-MAX_HISTORY),
  };
}

export interface StartOptions {
  workoutId: string;
  workoutName: string;
  exercises: Exercise[];
  strategy: StrategyId;
  timeLimit: number | null;
  now: number;
  /** Learned swap preferences used to order library swaps. */
  prefs?: SwapPrefs;
}

export function startSession(o: StartOptions): Session {
  const base: SessionCore = {
    exercises: o.exercises.map((e) => ({ ...e })),
    strategy: o.strategy,
    timeLimit: o.timeLimit,
    startedAt: o.now,
    doneIds: [],
    deferrals: {},
    extras: [],
    replacements: {},
    rejectedSwaps: {},
    displacedId: null,
    currentId: null,
    lastEvent: null,
    finishedAt: o.exercises.length === 0 ? o.now : null,
    endedEarly: false,
  };
  const first = pickNext(base, o.now, 'start', o.prefs);
  return {
    ...first,
    id: `s-${o.now.toString(36)}`,
    workoutId: o.workoutId,
    workoutName: o.workoutName,
    ...(o.prefs ? { prefs: o.prefs } : {}),
    history: [],
  };
}

export function isFinished(s: SessionCore): boolean {
  return s.finishedAt !== null;
}

/** Everything left has been put off since the last completion; the user decides what's next. */
export function isAllOnHold(s: SessionCore): boolean {
  return !isFinished(s) && s.currentId === null && remainingExercises(s.exercises, s.doneIds).length > 0;
}

export function currentExercise(s: SessionCore): Exercise | null {
  if (!s.currentId) return null;
  return s.exercises.find((e) => e.id === s.currentId) ?? s.extras.find((e) => e.id === s.currentId) ?? null;
}

/** The planned exercise a swap stands in for, if the card shows a swap. */
export function replacedExercise(s: SessionCore): Exercise | null {
  const cur = currentExercise(s);
  return cur?.replaces ? s.exercises.find((e) => e.id === cur.replaces) ?? null : null;
}

/** The swap that completed a planned exercise, if any. */
export function replacementFor(s: SessionCore, plannedId: string): Exercise | null {
  const id = s.replacements[plannedId];
  return id ? s.extras.find((e) => e.id === id) ?? null : null;
}

/** Done: mark the current exercise complete and choose the next one. */
export function completeCurrent(s: Session, now: number): Session {
  const cur = currentExercise(s);
  if (isFinished(s) || !cur) return s;
  // Completing a swap completes the planned exercise it stands in for.
  const plannedId = cur.replaces ?? cur.id;
  const doneIds = [...s.doneIds, plannedId];
  const next: SessionCore = {
    ...s,
    doneIds,
    replacements: cur.replaces ? { ...s.replacements, [plannedId]: cur.id } : s.replacements,
    displacedId: s.displacedId === plannedId ? null : s.displacedId,
    lastEvent: {
      kind: 'done',
      exerciseId: cur.id,
      name: cur.name,
      ...(cur.replaces ? { swap: true, forName: s.exercises.find((e) => e.id === plannedId)?.name } : {}),
    },
    currentId: null,
  };
  if (remainingExercises(next.exercises, doneIds).length === 0) {
    return commit(s, { ...next, finishedAt: now, endedEarly: false });
  }
  return commit(s, pickNext(next, now, 'done', s.prefs));
}

/**
 * Alternate: keep the current exercise in the plan but put it on hold until another
 * exercise is completed, then choose the next best one. Never removes anything.
 */
export function alternateCurrent(s: Session, now: number): Session {
  const cur = currentExercise(s);
  if (isFinished(s) || !cur) return s;

  if (cur.replaces) {
    // Turning down a swap: remember it so it isn't offered again for this exercise.
    const plannedId = cur.replaces;
    const rejected = [...(s.rejectedSwaps[plannedId] ?? []), cur.catalogId ?? cur.id];
    const next: SessionCore = {
      ...s,
      rejectedSwaps: { ...s.rejectedSwaps, [plannedId]: rejected },
      displacedId: plannedId,
      lastEvent: {
        kind: 'alternate',
        exerciseId: cur.id,
        name: cur.name,
        swap: true,
        forName: s.exercises.find((e) => e.id === plannedId)?.name,
      },
      currentId: null,
    };
    return commit(s, pickNext(next, now, 'alternate', s.prefs));
  }

  const id = cur.id;
  const prev = s.deferrals[id];
  const next: SessionCore = {
    ...s,
    deferrals: { ...s.deferrals, [id]: { count: (prev?.count ?? 0) + 1, heldAt: s.doneIds.length } },
    displacedId: id,
    lastEvent: { kind: 'alternate', exerciseId: id, name: cur.name },
    currentId: null,
  };
  return commit(s, pickNext(next, now, 'alternate', s.prefs));
}

/** Release everything on hold and recommend again. */
export function retryHeld(s: Session, now: number): Session {
  if (isFinished(s)) return s;
  const deferrals: Record<string, Deferral> = {};
  for (const [k, d] of Object.entries(s.deferrals)) deferrals[k] = { ...d, heldAt: null };
  const next: SessionCore = { ...s, deferrals, lastEvent: null, currentId: null };
  return commit(s, pickNext(next, now, 'retry', s.prefs));
}

/** Manually choose any remaining exercise (including ones on hold). */
export function selectExercise(s: Session, exerciseId: string): Session {
  if (isFinished(s) || s.doneIds.includes(exerciseId) || s.currentId === exerciseId) return s;
  if (!s.exercises.some((e) => e.id === exerciseId)) return s;
  return commit(s, { ...s, currentId: exerciseId, chosenByUser: true, lastEvent: null });
}

export function finishEarly(s: Session, now: number): Session {
  if (isFinished(s)) return s;
  return commit(s, { ...s, finishedAt: now, endedEarly: true, currentId: null, lastEvent: null });
}

export function canUndo(s: Session): boolean {
  return s.history.length > 0;
}

export function undo(s: Session): Session {
  if (!canUndo(s)) return s;
  const prev = s.history[s.history.length - 1];
  return {
    ...prev,
    id: s.id,
    workoutId: s.workoutId,
    workoutName: s.workoutName,
    ...(s.prefs ? { prefs: s.prefs } : {}),
    history: s.history.slice(0, -1),
  };
}

/** Start the same workout over with the same strategy (optionally with updated preferences). */
export function restartSession(s: Session, now: number, prefs: SwapPrefs | undefined = s.prefs): Session {
  return startSession({
    prefs,
    workoutId: s.workoutId,
    workoutName: s.workoutName,
    exercises: s.exercises,
    strategy: s.strategy,
    timeLimit: s.timeLimit,
    now,
  });
}

export type ExerciseStatus = 'done' | 'current' | 'on-hold' | 'later' | 'pending';

export function statusOf(s: SessionCore, id: string): ExerciseStatus {
  if (s.doneIds.includes(id)) return 'done';
  if (s.currentId === id || replacedExercise(s)?.id === id) return 'current';
  const d = s.deferrals[id];
  if (isHeld(d, s.doneIds.length)) return 'on-hold';
  if (d) return 'later';
  return 'pending';
}
