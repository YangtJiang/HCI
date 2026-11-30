/**
 * Swap suggestions from the exercise library for the "Same movement type" strategy.
 * Pure: the library is passed in (defaults to the bundled one).
 */
import { CATALOG, type CatalogEntry } from '../domain/catalog';
import { estimateMinutes } from '../domain/estimate';
import type { Equipment, Exercise, Movement } from '../domain/types';
import { similarity } from './features';
import { preferenceScore, type SwapPrefs } from './preferences';

/** Minimum similarity for a library exercise to count as a swap. */
export const MIN_SWAP_SIMILARITY = 0.6;
/** How many swaps may be offered (and turned down) for one planned exercise before moving on. */
export const MAX_SWAPS_PER_EXERCISE = 3;

/**
 * Penalty per turned-down swap that used the same equipment. Turning down a dumbbell swap
 * usually means the dumbbells are taken, so another dumbbell swap is unlikely to help
 * ("relevance isn't availability").
 */
export const BUSY_EQUIPMENT_PENALTY = 0.12;

export interface SubstituteOptions {
  /** Learned swap preferences (accepted/rejected history, familiar exercises). */
  prefs?: SwapPrefs;
  /** Equipment of swaps already turned down for this exercise; repeats count more. */
  busyEquipment?: readonly Equipment[];
}

/** Movements where a swap makes sense. Warm-ups, stretches and unknown exercises are never swapped. */
const SWAPPABLE: Movement[] = [
  'horizontal-push',
  'vertical-push',
  'horizontal-pull',
  'vertical-pull',
  'squat',
  'hinge',
  'lunge',
  'isolation',
  'core',
  'carry',
  'cardio',
];

export function substituteId(target: Exercise, entry: CatalogEntry): string {
  return `swap:${target.id}:${entry.id}`;
}

/** Turn a library entry into a swap for `target`: same sets/reps/slot/priority, its own metadata. */
export function toSubstitute(target: Exercise, entry: CatalogEntry): Exercise {
  return {
    id: substituteId(target, entry),
    name: entry.name,
    sets: target.sets,
    reps: target.reps,
    minutes: estimateMinutes({
      sets: target.sets,
      reps: target.reps,
      fatigue: entry.fatigue,
      movement: entry.movement,
      defaultMinutes: entry.defaultMinutes,
    }),
    priority: target.priority,
    position: target.position,
    catalogId: entry.id,
    match: 'exact',
    movement: entry.movement,
    primary: [...entry.primary],
    secondary: [...entry.secondary],
    fatigue: entry.fatigue,
    equipment: entry.equipment,
    replaces: target.id,
  };
}

/**
 * The library exercises most similar to `target`, best first.
 *
 * Ranked by similarity (movement pattern + muscles), plus a small bonus for different
 * equipment (variety instead of near-duplicates; not for cardio), minus a penalty for a
 * different effort level, then library order. `excludeCatalogIds` removes exercises already
 * in the plan or already turned down.
 *
 * Personalization (`options`): learned preferences add a bonus for swaps the user accepted
 * before and exercises they know, and a penalty for swaps they keep turning down; equipment
 * of swaps already turned down for this exercise is penalized. These only reorder swaps
 * that already pass the similarity threshold.
 */
export function findSubstitutes(
  target: Exercise,
  excludeCatalogIds: ReadonlySet<string>,
  limit = MAX_SWAPS_PER_EXERCISE,
  library: CatalogEntry[] = CATALOG,
  options: SubstituteOptions = {},
): Exercise[] {
  const busy = options.busyEquipment ?? [];
  if (limit <= 0 || !SWAPPABLE.includes(target.movement)) return [];
  if (target.primary.length === 0 && target.movement !== 'cardio') return [];

  const scored: { sub: Exercise; score: number; index: number }[] = [];
  for (const [index, entry] of library.entries()) {
    if (entry.id === target.catalogId || excludeCatalogIds.has(entry.id)) continue;
    if (entry.movement === 'cardio' ? target.movement !== 'cardio' : target.movement === 'cardio') continue;
    const sub = toSubstitute(target, entry);
    const sim = target.movement === 'cardio' ? 1 : similarity(sub, target);
    if (sim < MIN_SWAP_SIMILARITY) continue;
    const variety = target.movement !== 'cardio' && target.equipment && entry.equipment !== target.equipment ? 0.05 : 0;
    const effortGap = Math.abs(entry.fatigue - target.fatigue) * 0.03;
    const busyPenalty = busy.filter((eq) => eq === entry.equipment).length * BUSY_EQUIPMENT_PENALTY;
    const learned = preferenceScore(options.prefs, target, entry.id);
    scored.push({ sub, score: sim + variety - effortGap - busyPenalty + learned, index });
  }
  // Ties go to library order (common exercises are listed first), so results are deterministic.
  return scored
    .sort((a, b) => b.score - a.score || a.index - b.index)
    .slice(0, limit)
    .map((s) => s.sub);
}
