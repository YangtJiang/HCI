/**
 * Learned swap preferences ("which substitutes does this user like?").
 *
 * Pure data + pure functions. The app records, after each workout, which library swaps the
 * user accepted (did) or turned down, and which exercises they have done at all. Swap
 * ranking then nudges toward swaps the user has accepted before and exercises they know,
 * and away from ones they keep turning down. Similarity still decides what counts as a
 * swap; preferences only reorder valid swaps.
 */
import { normalizeName } from '../domain/match';
import type { Exercise } from '../domain/types';

export interface SwapStat {
  accepted: number;
  rejected: number;
}

export interface SwapPrefs {
  /** `${plannedKey}>${swapCatalogId}` → how that specific swap went. */
  pairs: Record<string, SwapStat>;
  /** Swap catalog id → how it went as a swap for anything. */
  exercises: Record<string, SwapStat>;
  /** Catalog ids the user has completed, most recent first (familiar exercises). */
  familiar: string[];
}

export const EMPTY_PREFS: SwapPrefs = { pairs: {}, exercises: {}, familiar: [] };

const MAX_FAMILIAR = 300;
/** Weight of the history for this exact planned → swap pair. */
const PAIR_WEIGHT = 0.3;
/** Weight of the swap's overall history (any planned exercise). */
const OVERALL_WEIGHT = 0.1;
/** Bonus for an exercise the user has done before (unfamiliar swaps like "Decline" drop). */
const FAMILIAR_BONUS = 0.08;

/** Stable key for a planned exercise across workouts. */
export function plannedKey(e: Pick<Exercise, 'catalogId' | 'name'>): string {
  return e.catalogId ?? `name:${normalizeName(e.name)}`;
}

function pairKey(planned: Pick<Exercise, 'catalogId' | 'name'>, swapCatalogId: string): string {
  return `${plannedKey(planned)}>${swapCatalogId}`;
}

/** −1 (always turned down) … +1 (always accepted), shrunk toward 0 when there is little data. */
function lean(s: SwapStat | undefined, prior: number): number {
  if (!s) return 0;
  return (s.accepted - s.rejected) / (s.accepted + s.rejected + prior);
}

export function isFamiliar(prefs: SwapPrefs | undefined, catalogId: string | null | undefined): boolean {
  return !!prefs && !!catalogId && prefs.familiar.includes(catalogId);
}

/** Times this swap was accepted for this planned exercise before. */
export function acceptedBefore(prefs: SwapPrefs | undefined, planned: Pick<Exercise, 'catalogId' | 'name'>, swapCatalogId: string): number {
  return prefs?.pairs[pairKey(planned, swapCatalogId)]?.accepted ?? 0;
}

/** Ranking adjustment for offering `swapCatalogId` in place of `planned`. Roughly −0.4 … +0.5. */
export function preferenceScore(prefs: SwapPrefs | undefined, planned: Pick<Exercise, 'catalogId' | 'name'>, swapCatalogId: string): number {
  if (!prefs) return 0;
  return (
    PAIR_WEIGHT * lean(prefs.pairs[pairKey(planned, swapCatalogId)], 1) +
    OVERALL_WEIGHT * lean(prefs.exercises[swapCatalogId], 2) +
    (isFamiliar(prefs, swapCatalogId) ? FAMILIAR_BONUS : 0)
  );
}

function bump(map: Record<string, SwapStat>, key: string, field: keyof SwapStat): Record<string, SwapStat> {
  const prev = map[key] ?? { accepted: 0, rejected: 0 };
  return { ...map, [key]: { ...prev, [field]: prev[field] + 1 } };
}

/** The parts of a finished (or abandoned) session that preferences learn from. */
export interface SessionOutcome {
  exercises: Exercise[];
  extras: Exercise[];
  doneIds: string[];
  replacements: Record<string, string>;
  rejectedSwaps: Record<string, string[]>;
}

/** Fold one session's swap decisions and completed exercises into the preferences. */
export function learnFromSession(prefs: SwapPrefs, s: SessionOutcome): SwapPrefs {
  let { pairs, exercises } = prefs;
  const planned = new Map(s.exercises.map((e) => [e.id, e]));
  const extras = new Map(s.extras.map((e) => [e.id, e]));
  const doneCatalog: string[] = [];

  for (const id of s.doneIds) {
    const swap = s.replacements[id] ? extras.get(s.replacements[id]) : undefined;
    const p = planned.get(id);
    if (swap?.catalogId && p) {
      pairs = bump(pairs, pairKey(p, swap.catalogId), 'accepted');
      exercises = bump(exercises, swap.catalogId, 'accepted');
      doneCatalog.push(swap.catalogId);
    } else if (p?.catalogId) {
      doneCatalog.push(p.catalogId);
    }
  }
  for (const [plannedId, rejected] of Object.entries(s.rejectedSwaps)) {
    const p = planned.get(plannedId);
    if (!p) continue;
    for (const catalogId of rejected) {
      pairs = bump(pairs, pairKey(p, catalogId), 'rejected');
      exercises = bump(exercises, catalogId, 'rejected');
    }
  }
  const familiar = [...new Set([...doneCatalog, ...prefs.familiar])].slice(0, MAX_FAMILIAR);
  return { pairs, exercises, familiar };
}

/** Number of swap decisions recorded (for the "learned from N swaps" note). */
export function decisionCount(prefs: SwapPrefs): number {
  return Object.values(prefs.exercises).reduce((n, s) => n + s.accepted + s.rejected, 0);
}

/** Defensive load of saved preferences. */
export function sanitizePrefs(raw: unknown): SwapPrefs {
  if (!raw || typeof raw !== 'object') return EMPTY_PREFS;
  const r = raw as Partial<SwapPrefs>;
  const stats = (m: unknown): Record<string, SwapStat> => {
    if (!m || typeof m !== 'object') return {};
    const out: Record<string, SwapStat> = {};
    for (const [k, v] of Object.entries(m as Record<string, Partial<SwapStat>>)) {
      if (v && typeof v.accepted === 'number' && typeof v.rejected === 'number') out[k] = { accepted: v.accepted, rejected: v.rejected };
    }
    return out;
  };
  return {
    pairs: stats(r.pairs),
    exercises: stats(r.exercises),
    familiar: Array.isArray(r.familiar) ? r.familiar.filter((x): x is string => typeof x === 'string').slice(0, MAX_FAMILIAR) : [],
  };
}
