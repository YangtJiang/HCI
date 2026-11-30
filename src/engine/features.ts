/**
 * Pure, strategy-independent features shared by all ranking strategies.
 * Every function here is deterministic and side-effect free.
 */
import type { Exercise, Movement, Muscle } from '../domain/types';

const PRIMARY_WEIGHT = 1;
const SECONDARY_WEIGHT = 0.5;

export function muscleVector(e: Pick<Exercise, 'primary' | 'secondary'>): Map<Muscle, number> {
  const v = new Map<Muscle, number>();
  for (const m of e.secondary) v.set(m, SECONDARY_WEIGHT);
  for (const m of e.primary) v.set(m, PRIMARY_WEIGHT);
  return v;
}

/** Weighted Jaccard overlap of muscle involvement, 0–1. */
export function muscleOverlap(a: Exercise, b: Exercise): number {
  const va = muscleVector(a);
  const vb = muscleVector(b);
  let min = 0;
  let max = 0;
  for (const m of new Set([...va.keys(), ...vb.keys()])) {
    const x = va.get(m) ?? 0;
    const y = vb.get(m) ?? 0;
    min += Math.min(x, y);
    max += Math.max(x, y);
  }
  return max === 0 ? 0 : min / max;
}

/** Related movement patterns (symmetric). Same pattern = 1. Unlisted pairs = 0. */
const RELATED_PATTERNS: [Movement, Movement, number][] = [
  ['horizontal-push', 'vertical-push', 0.5],
  ['horizontal-pull', 'vertical-pull', 0.5],
  ['squat', 'lunge', 0.6],
  ['squat', 'hinge', 0.3],
  ['hinge', 'lunge', 0.3],
  ['hinge', 'carry', 0.3],
  ['cardio', 'warmup', 0.5],
  ['mobility', 'warmup', 0.5],
  ['core', 'carry', 0.3],
];

export function patternSimilarity(a: Movement, b: Movement): number {
  if (a === 'other' || b === 'other') return 0;
  if (a === b) return 1;
  for (const [x, y, s] of RELATED_PATTERNS) if ((x === a && y === b) || (x === b && y === a)) return s;
  return 0;
}

/**
 * How similar two exercises are, 0–1: half movement pattern, half muscles.
 * Two isolation exercises count as the same pattern only if they share a main muscle.
 */
export function similarity(a: Exercise, b: Exercise): number {
  if (a.id === b.id) return 1;
  if (a.catalogId && a.catalogId === b.catalogId) return 1;
  const pattern =
    a.movement === 'isolation' && b.movement === 'isolation'
      ? a.primary.some((m) => b.primary.includes(m))
        ? 1 // e.g. two lateral-raise variations
        : 0.3
      : patternSimilarity(a.movement, b.movement);
  return 0.5 * pattern + 0.5 * muscleOverlap(a, b);
}

/** How demanding an exercise is, 0.2–1. */
export function demand(e: Exercise): number {
  return e.fatigue / 5;
}

/** Explicit priority as a 0–1 preference (null = neutral). */
export function priorityValue(e: Exercise): number {
  if (e.priority === 'high') return 1;
  if (e.priority === 'low') return 0;
  return 0.5;
}

/** How much the user cares about the exercise, used to weight protection. */
export function importance(e: Exercise): number {
  if (e.priority === 'high') return 1;
  if (e.priority === 'low') return 0.3;
  return 0.6;
}

/**
 * How much the exercise benefits from being done fresh: important and demanding
 * lifts (a heavy, high-priority squat) most; light, low-priority isolation least.
 */
export function sensitivity(e: Exercise): number {
  return importance(e) * demand(e);
}

/**
 * Estimated fatigue interference of doing `a` before `b`, 0–1.
 *
 * The share of `b`'s muscle demand that `a` also loads, scaled by how fatiguing `a` is.
 * Primary muscles count fully, secondary muscles (synergists) half — so triceps work
 * before a bench press counts, but less than chest work does. If `b` has no known
 * muscles, interference is 0 (we don't guess).
 */
export function interference(a: Exercise, b: Exercise): number {
  const load = muscleVector(a);
  const need = muscleVector(b);
  let totalNeed = 0;
  let shared = 0;
  for (const [m, n] of need) {
    totalNeed += n;
    shared += (load.get(m) ?? 0) * n;
  }
  if (totalNeed === 0) return 0;
  const fatigueScale = 0.4 + 0.6 * demand(a);
  return Math.min(1, (shared / totalNeed) * fatigueScale);
}
