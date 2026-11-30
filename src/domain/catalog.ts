import library from '../data/exercise-library.json';
import { MOVEMENT_LABELS, MUSCLE_LABELS } from './labels';
import type { Equipment, ExerciseMeta, Fatigue, Movement, Muscle } from './types';

/**
 * Exercise library, loaded from `src/data/exercise-library.json`.
 *
 * Used to (1) recognize exercises the user types and (2) suggest similar swaps for the
 * "Same movement type" strategy. `fatigue` is a coarse 1–5 estimate of how demanding the lift
 * is, which also stands in for how sensitive it is to being done while tired. Values are
 * reasonable defaults for a prototype, not validated measurements.
 */
export interface CatalogEntry extends ExerciseMeta {
  id: string;
  name: string;
  equipment: Equipment;
  /** Alternative spellings; normalized at lookup time. */
  aliases: string[];
  /** For timed activities (warm-ups, cardio, stretching): default minutes. */
  defaultMinutes?: number;
}

const EQUIPMENT: Equipment[] = ['barbell', 'dumbbell', 'machine', 'cable', 'smith', 'bodyweight', 'kettlebell', 'band', 'plate', 'other'];

interface RawEntry {
  id?: unknown;
  name?: unknown;
  movement?: unknown;
  equipment?: unknown;
  primary?: unknown;
  secondary?: unknown;
  fatigue?: unknown;
  aliases?: unknown;
  defaultMinutes?: unknown;
}

const isMuscle = (m: unknown): m is Muscle => typeof m === 'string' && m in MUSCLE_LABELS;

/** Validate one library row; invalid fields fall back to safe values, rows without id/name are dropped. */
export function toCatalogEntry(raw: RawEntry): CatalogEntry | null {
  if (typeof raw.id !== 'string' || typeof raw.name !== 'string' || !raw.id || !raw.name) return null;
  const movement = typeof raw.movement === 'string' && raw.movement in MOVEMENT_LABELS ? (raw.movement as Movement) : 'other';
  const fatigue = typeof raw.fatigue === 'number' ? (Math.min(5, Math.max(1, Math.round(raw.fatigue))) as Fatigue) : 3;
  return {
    id: raw.id,
    name: raw.name,
    movement,
    equipment: EQUIPMENT.includes(raw.equipment as Equipment) ? (raw.equipment as Equipment) : 'other',
    primary: Array.isArray(raw.primary) ? raw.primary.filter(isMuscle) : [],
    secondary: Array.isArray(raw.secondary) ? raw.secondary.filter(isMuscle) : [],
    fatigue,
    aliases: Array.isArray(raw.aliases) ? raw.aliases.filter((a): a is string => typeof a === 'string') : [],
    ...(typeof raw.defaultMinutes === 'number' ? { defaultMinutes: raw.defaultMinutes } : {}),
  };
}

export const CATALOG: CatalogEntry[] = (library.exercises as RawEntry[])
  .map(toCatalogEntry)
  .filter((e): e is CatalogEntry => e !== null);

export const CATALOG_BY_ID: Record<string, CatalogEntry> = Object.fromEntries(CATALOG.map((c) => [c.id, c]));
