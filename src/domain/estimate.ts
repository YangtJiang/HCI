import type { Fatigue, Movement } from './types';

/** Rest between sets (seconds) by effort level: heavier lifts need longer rest. */
const REST_SECONDS: Record<Fatigue, number> = { 1: 60, 2: 75, 3: 105, 4: 150, 5: 180 };
/** Setup + warm-up sets (minutes) by effort level. */
const SETUP_MINUTES: Record<Fatigue, number> = { 1: 1, 2: 1, 3: 1.5, 4: 3, 5: 4 };
const SECONDS_PER_REP = 3;
export const DEFAULT_SETS = 3;
const DEFAULT_REPS = 10;
const TIMED_MOVEMENTS: Movement[] = ['cardio', 'warmup', 'mobility'];

export interface EstimateInput {
  sets: number | null;
  reps: string | null;
  fatigue: Fatigue;
  movement: Movement;
  /** Explicit duration from the text, e.g. "Treadmill 10 min". */
  durationMinutes?: number | null;
  /** Catalog default for timed activities. */
  defaultMinutes?: number;
}

/** Parse the work portion of one set in seconds from a reps string ("8", "8-12", "30s", "1 min"). */
export function workSecondsPerSet(reps: string | null): number {
  if (!reps) return DEFAULT_REPS * SECONDS_PER_REP;
  const timed = reps.match(/^(\d+(?:\.\d+)?)\s*(s|sec|secs|seconds|m|min|mins|minutes)$/i);
  if (timed) {
    const n = parseFloat(timed[1]);
    return /^m/i.test(timed[2]) ? n * 60 : n;
  }
  const nums = reps.match(/\d+/g);
  if (!nums) return 12 * SECONDS_PER_REP; // AMRAP / max
  const avg = nums.map(Number).reduce((a, b) => a + b, 0) / nums.length;
  return Math.min(avg, 30) * SECONDS_PER_REP;
}

/**
 * Estimated minutes for the whole exercise: setup + work + rest between sets + ~1 minute to
 * move on. Rounded to whole minutes, at least 2. Timed activities use their stated duration.
 */
export function estimateMinutes(input: EstimateInput): number {
  if (input.durationMinutes && input.durationMinutes > 0) return Math.max(1, Math.round(input.durationMinutes));
  if (TIMED_MOVEMENTS.includes(input.movement) && !input.sets) return input.defaultMinutes ?? 10;

  const sets = input.sets ?? DEFAULT_SETS;
  const work = sets * (workSecondsPerSet(input.reps) + 10);
  const rest = Math.max(0, sets - 1) * REST_SECONDS[input.fatigue];
  const total = SETUP_MINUTES[input.fatigue] + (work + rest) / 60 + 1;
  return Math.max(2, Math.round(total));
}
