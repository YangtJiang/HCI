/**
 * Deterministic ranking engine. Pure functions only — no React, no storage, no clock.
 *
 * Pipeline:
 *   1. Eligibility: not done, and not "on hold" (put off with Alternate and no exercise
 *      completed since), unless the caller asks to include held exercises.
 *   2. Tier (hard sequencing, kept conservative):
 *        0  leading warm-ups (listed before any other exercise, not put off)
 *        1  everything else
 *        2  trailing cool-downs / stretches (listed after everything else)
 *        3  a repeat of the same exercise while an earlier copy is still pending
 *      Optional off-plan swaps (input.substitutes) join the candidates in their target's slot.
 *   3. Score: shared features × strategy weights (strategies.ts).
 *   4. Sort: tier ↑, score ↓, original position ↑, id ↑ — a total order, so ties are stable.
 */
import type { Exercise, StrategyId } from '../domain/types';
import {
  importance,
  interference,
  priorityValue,
  sensitivity,
  similarity,
} from './features';
import { STRATEGIES, scoreFeatures, type CandidateFeatures } from './strategies';

export interface Deferral {
  /** Times Alternate was pressed on this exercise. */
  count: number;
  /** Completed-exercise count when it was last put off; null once released. */
  heldAt: number | null;
}

export interface RankInput {
  exercises: Exercise[];
  doneIds: readonly string[];
  deferrals: Readonly<Record<string, Deferral>>;
  /** The exercise most recently put off and not yet done; the reference for similarity/protection. */
  displacedId: string | null;
  strategy: StrategyId;
  /** Minutes left in the user's time limit, or null for no limit. */
  minutesLeft: number | null;
  lastAction?: 'start' | 'done' | 'alternate' | 'retry' | 'select';
  /** Include exercises that are on hold (used for "try them again"). */
  includeHeld?: boolean;
  /**
   * Off-plan swaps to consider alongside the plan (each has `replaces` set to a planned id).
   * They take the slot, priority and order of the exercise they replace.
   */
  substitutes?: readonly Exercise[];
}

export interface RankedCandidate {
  exercise: Exercise;
  tier: number;
  score: number;
  features: CandidateFeatures;
}

const DISPLACED_PROTECTION_BOOST = 2;
const EPS = 1e-9;

export function isHeld(d: Deferral | undefined, completedCount: number): boolean {
  return !!d && d.heldAt !== null && d.heldAt === completedCount;
}

/** Remaining (not done) exercises in original order. */
export function remainingExercises(exercises: Exercise[], doneIds: readonly string[]): Exercise[] {
  const done = new Set(doneIds);
  return exercises.filter((e) => !done.has(e.id)).sort((a, b) => a.position - b.position);
}

export function eligibleExercises(input: RankInput): Exercise[] {
  const completed = input.doneIds.length;
  const remaining = remainingExercises(input.exercises, input.doneIds);
  const remainingIds = new Set(remaining.map((e) => e.id));
  const planned = remaining.filter((e) => input.includeHeld || !isHeld(input.deferrals[e.id], completed));
  const swaps = (input.substitutes ?? []).filter((s) => s.replaces && remainingIds.has(s.replaces));
  return [...planned, ...swaps];
}

const COOLDOWN: Exercise['movement'][] = ['mobility'];

function tierOf(e: Exercise, all: Exercise[], remaining: Exercise[], deferrals: RankInput['deferrals']): number {
  const sorted = [...all].sort((a, b) => a.position - b.position);
  const idx = sorted.findIndex((x) => x.id === (e.replaces ?? e.id));
  const before = sorted.slice(0, idx);
  const after = sorted.slice(idx + 1);

  if (!e.replaces && e.catalogId && remaining.some((r) => r.position < e.position && r.catalogId === e.catalogId && !deferrals[r.id])) {
    return 3;
  }
  if (e.movement === 'warmup' && before.every((x) => x.movement === 'warmup') && !deferrals[e.id]) return 0;
  if (COOLDOWN.includes(e.movement) && idx > 0 && after.every((x) => COOLDOWN.includes(x.movement))) return 2;
  return 1;
}

/**
 * Pick the most valuable subset of `remaining` that fits in `minutesLeft`:
 * greedy by importance, then by how much it benefits from being done fresh, then order.
 */
export function timeBudgetSet(remaining: Exercise[], minutesLeft: number): Set<string> {
  const order = [...remaining].sort(
    (a, b) =>
      importance(b) - importance(a) ||
      sensitivity(b) - sensitivity(a) ||
      a.position - b.position ||
      a.id.localeCompare(b.id),
  );
  const keep = new Set<string>();
  let used = 0;
  for (const e of order) {
    if (used + e.minutes <= minutesLeft) {
      keep.add(e.id);
      used += e.minutes;
    }
  }
  return keep;
}

export function computeFeatures(input: RankInput, candidates: Exercise[]): Map<string, CandidateFeatures> {
  const remaining = remainingExercises(input.exercises, input.doneIds);
  const displaced = input.displacedId ? remaining.find((e) => e.id === input.displacedId) ?? null : null;
  const rankInRemaining = new Map(remaining.map((e, i) => [e.id, i]));
  const keep = input.minutesLeft !== null ? timeBudgetSet(remaining, input.minutesLeft) : null;

  const densities = candidates.map((c) => importance(c) / Math.max(1, c.minutes));
  const maxDensity = Math.max(...densities, EPS);
  const minutes = candidates.map((c) => c.minutes);
  const minMin = Math.min(...minutes);
  const maxMin = Math.max(...minutes);

  const out = new Map<string, CandidateFeatures>();
  candidates.forEach((c, i) => {
    // A swap stands in for the exercise it replaces, so that one isn't a "later" target.
    const slotId = c.replaces ?? c.id;
    const others = remaining.filter((t) => t.id !== c.id && t.id !== slotId);

    // Protection of important remaining exercises, weighted by how much each benefits from freshness.
    let worst = 0;
    let sum = 0;
    let guard = 0;
    const own = sensitivity(c);
    for (const t of others) {
      const boost = displaced && t.id === displaced.id ? DISPLACED_PROTECTION_BOOST : 1;
      // Only count harm to exercises that matter more than this one: doing a heavy squat
      // before a lighter leg press is the right order, not interference.
      const harm = Math.max(0, Math.min(1, sensitivity(t) * boost) - own) * interference(c, t);
      worst = Math.max(worst, harm);
      sum += harm;
      if (t.priority === 'high' && t.fatigue >= 3) guard = Math.max(guard, interference(c, t));
    }
    const damage = others.length ? 0.7 * worst + 0.3 * (sum / others.length) : 0;

    const rank = rankInRemaining.get(slotId) ?? 0;
    out.set(c.id, {
      order: remaining.length <= 1 ? 1 : 1 - rank / (remaining.length - 1),
      similarity: displaced ? similarity(c, displaced) : 0,
      priority: priorityValue(c),
      sensitivity: sensitivity(c),
      damage,
      guard,
      density: densities[i] / maxDensity,
      fit: keep ? (keep.has(slotId) ? 1 : 0) : 0,
      quickness: maxMin === minMin ? 1 : (maxMin - c.minutes) / (maxMin - minMin),
      // The first Alternate is already handled by the hold; only repeated ones are penalized.
      deferrals: Math.max(0, (input.deferrals[c.id]?.count ?? 0) - 1),
      offPlan: c.replaces ? 1 : 0,
    });
  });
  return out;
}

export function compareRanked(a: RankedCandidate, b: RankedCandidate): number {
  if (a.tier !== b.tier) return a.tier - b.tier;
  if (Math.abs(a.score - b.score) > EPS) return b.score - a.score;
  if (a.exercise.position !== b.exercise.position) return a.exercise.position - b.exercise.position;
  return a.exercise.id.localeCompare(b.exercise.id);
}

/** All eligible exercises, best first. Empty if nothing is eligible (e.g. everything left is on hold). */
export function rankCandidates(input: RankInput): RankedCandidate[] {
  const candidates = eligibleExercises(input);
  if (candidates.length === 0) return [];
  const remaining = remainingExercises(input.exercises, input.doneIds);
  const features = computeFeatures(input, candidates);
  const weights = STRATEGIES[input.strategy].weights({
    hasTimeLimit: input.minutesLeft !== null,
    afterAlternate: input.lastAction === 'alternate',
  });
  return candidates
    .map((exercise) => {
      const f = features.get(exercise.id)!;
      return {
        exercise,
        tier: tierOf(exercise, input.exercises, remaining, input.deferrals),
        score: scoreFeatures(f, weights),
        features: f,
      };
    })
    .sort(compareRanked);
}

export function recommendNext(input: RankInput): Exercise | null {
  return rankCandidates(input)[0]?.exercise ?? null;
}
